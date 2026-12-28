import {expect,test,type Page} from '@playwright/test';
import type {useGame} from '../src/app/store';
import type {GameController} from '../src/app/controller';
import type {GameView} from '../src/render/gameView';

interface View {frame(...args:unknown[]):void; drawCalls?:number}
const draws=(page:Page)=>page.evaluate(()=>(window.__pk as unknown as {view:View}).view.drawCalls!);
const frames=(page:Page,count:number)=>page.evaluate(async n=>{
  for(let i=0;i<n;i++)await new Promise<void>(r=>requestAnimationFrame(()=>r()));
},count);

test('low quality menus keep the picture and stop submitting 3D frames until resize or returning to play',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {view}=window.__pk as unknown as {view:View},frame=view.frame.bind(view);
    view.drawCalls=0;view.frame=(...args)=>{view.drawCalls!++;frame(...args)};
  });
  await expect.poll(()=>draws(page)).toBeGreaterThan(0); // title stays animated
  await page.locator('.solo-line').click();
  await expect(page.locator('.panel')).toBeVisible();
  await frames(page,5);
  const idle=await draws(page);await frames(page,12);
  expect(await draws(page)).toBe(idle);
  const size=page.viewportSize()!;
  await page.setViewportSize({width:Math.max(320,size.width-20),height:size.height-20});
  await expect.poll(()=>draws(page)).toBeGreaterThan(idle);
  await frames(page,5);
  const resized=await draws(page);await frames(page,12);
  expect(await draws(page)).toBe(resized);
  await page.evaluate(()=>window.__pk.controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect.poll(()=>draws(page)).toBeGreaterThan(resized);
  await page.waitForFunction(()=>window.__pk.controller.hub.enabled);
  expect(errors).toEqual([]);
});

test('focused setting sliders keep native keyboard adjustment instead of navigating away',async({page})=>{
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true,master:.5});
    window.__pk.store.getState().set({screen:'settings'});
  });
  const slider=page.locator('.slide input[type="range"]').first();
  await slider.focus();
  await slider.press('ArrowUp');
  await expect(slider).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().settings.master)).toBeCloseTo(.55);
  await slider.press('ArrowDown');
  await expect(slider).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().settings.master)).toBeCloseTo(.5);
  await slider.press('ArrowRight');
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().settings.master)).toBeCloseTo(.55);
});

test('a focused setting slider repeats held gamepad directions and saves the real value',async({page})=>{
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const pad={connected:true,index:0,id:'test-slider',buttons:[],axes:[0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
    (window as unknown as {setPadAxis(x:number):void}).setPadAxis=x=>{pad.axes[0]=x;};
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true,master:.5});
    window.__pk.store.getState().set({screen:'settings'});
  });
  const slider=page.locator('.slide input[type="range"]').first();await slider.focus();
  await frames(page,3);
  const move=(x:number)=>page.evaluate(x=>(window as unknown as {setPadAxis(x:number):void}).setPadAxis(x),x);
  const volume=()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().settings.master);
  // A CI software-rendered frame may arrive late; observe the repeated change
  // rather than requiring the transient first step to still be visible.
  await move(1);await expect.poll(volume).toBeGreaterThanOrEqual(.6);await expect(slider).toBeFocused();
  await move(0);await frames(page,3);const held=await volume();await frames(page,5);expect(await volume()).toBe(held);
  await move(-1);await expect.poll(volume).toBeLessThan(held);await move(0);await expect(slider).toBeFocused();
});

test('medium decorative menus submit about half as many 3D frames at a 60Hz clock while play and input remain unthrottled',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/?offline&quality=medium&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true});
    window.__pk.store.getState().set({screen:'settings'});
  });
  await expect(page.locator('.panel')).toBeVisible();
  const measured=await page.evaluate(()=>{
    const {controller:c,view}=window.__pk as unknown as {controller:GameController;view:GameView};
    const timing=c as unknown as {last:number;time:number};
    const draw=view.frame.bind(view),poll=c.hub.poll.bind(c.hub);
    c.stop();let submissions=0,inputs=0;
    view.frame=(...args:Parameters<typeof view.frame>)=>{submissions++;draw(...args)};
    c.hub.poll=(...args:Parameters<typeof c.hub.poll>)=>{inputs++;poll(...args)};
    let now=timing.last;const before=timing.time,step=()=>{now+=1000/60;c.frame(now);};
    for(let i=0;i<12;i++)step();
    const menu={submissions,inputs,seconds:timing.time-before,tier:view.tier};
    const beforePlay=submissions,inputsBeforePlay=inputs;
    c.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'});
    for(let i=0;i<4;i++)step();
    return {menu,play:{submissions:submissions-beforePlay,inputs:inputs-inputsBeforePlay}};
  });
  expect(measured.menu.tier).toBe('medium');
  expect(measured.menu.inputs).toBe(12);expect(measured.menu.seconds).toBeCloseTo(.2,3);
  expect(measured.menu.submissions).toBeGreaterThanOrEqual(5);expect(measured.menu.submissions).toBeLessThanOrEqual(7);
  expect(measured.play.submissions).toBe(4);expect(measured.play.inputs).toBe(4);
  expect(errors).toEqual([]);
});
