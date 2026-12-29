import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import {HEADER_DIVE_CONTACT,HEADER_PRACTICE_PACE,type HeaderDrill} from '../src/core/headerDrill';
import {headerLane} from '../src/core/headerTarget';
import type {Vec2} from '../src/core/types';
interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
interface HeaderController {headerFrame(real:number):void;headerDrill:HeaderDrill;world:{crossing:Vec2|null}}
interface Pad {axes:number[];buttons:{pressed:boolean;value:number}[];index:number}
test('gamepad stick or D-pad with A aims a diving header in one sample, never from the held serve press',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.addInitScript(()=>{
    const pad={connected:true,index:0,id:'header gamepad',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});Object.assign(window,{__headerPad:pad});
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller,store,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'en',tutorialDone:true});store.getState().set({screen:'solo'});
    return {profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};
  });
  await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice'),serve=screen.getByRole('button',{name:'Serve cross',exact:true}),directions=screen.locator('.header-directions');
  const frames=()=>page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise<void>(r=>requestAnimationFrame(()=>r()));});
  const setPad=(a:boolean,x=0,right=false)=>page.evaluate(({a,x,right})=>{
    const pad=(window as unknown as {__headerPad:Pad}).__headerPad;
    pad.axes[0]=x;Object.assign(pad.buttons[0]!,{pressed:a,value:a?1:0});Object.assign(pad.buttons[15]!,{pressed:right,value:right?1:0});
  },{a,x,right});
  // Only cap the test's simulation clock at the readable cue. The input
  // arrives through actual browser Gamepad polling and the physics is unchanged.
  await page.evaluate(({lead,pace})=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,frame=c.headerFrame.bind(c);
    c.headerFrame=(elapsed:number)=>{
      const d=c.headerDrill;
      if(!d||!d.active||d.inputAt!==null||d.result){frame(elapsed);return;}
      const stop=(d as unknown as {feed:{arrival:number}}).feed.arrival-lead;
      if(d.time<stop)frame(Math.min(elapsed,Math.max(.012,(stop-d.time+.008)/pace)));
    };
  },{lead:HEADER_DIVE_CONTACT+.05,pace:HEADER_PRACTICE_PACE});
  const state=()=>page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,d=c.headerDrill;
    return {aim:d.aim,inputAt:d.inputAt,result:d.result,contact:d.contact!==null,crossing:c.world.crossing};
  });
  await serve.focus();await setPad(true);await expect(directions).toBeVisible();await frames();
  await expect(directions.locator('kbd')).toHaveText(['1 · ←+A','2 · A','3 · →+A']);
  expect(await directions.evaluate(el=>[...el.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth;}))).toBe(true);
  // The A press which served the cross must be released, even if the stick moves.
  await setPad(true,-1);await frames();expect((await state()).inputAt).toBeNull();
  await setPad(false);await frames();
  for(const [i,aim] of ([-1,1,0] as const).entries()){
    await page.waitForFunction(lead=>{
      const d=((window.__pk as unknown as PK).controller as unknown as HeaderController).headerDrill;
      return d.time>=(d as unknown as {feed:{arrival:number}}).feed.arrival-lead;
    },HEADER_DIVE_CONTACT+.05);
    // A directional confirm must use its sampled direction; neutral A must
    // aim centre even if menu focus was left on a side button.
    await directions.getByRole('button',{name:aim===0?'Left':'Centre',exact:true}).focus();
    await setPad(true,aim===-1?-1:0,aim===1);
    await expect.poll(async()=> (await state()).inputAt).not.toBeNull();
    expect((await state()).aim).toBe(aim);
    await setPad(false);await frames();
    await page.evaluate(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerFrame(5));
    await expect(screen.locator('.header-score')).toContainText(`Goals ${i+1}/${i+1}`);
    const judged=await state();expect(judged.contact).toBe(true);expect(judged.result).toBe('goal');expect(headerLane(judged.crossing!.x)).toBe(aim);
    if(i<2){await serve.focus();await setPad(true);await expect(directions).toBeVisible();await frames();await setPad(false);await frames();}
  }
  expect(await page.evaluate(()=>{const {store,club}=window.__pk as unknown as PK;return {profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};})).toEqual(before);
});
