import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {GameController} from '../src/app/controller';
import {HEADER_DIVE_CONTACT,HEADER_PRACTICE_PACE,type HeaderServe} from '../src/core/headerDrill';
import type {Vec3} from '../src/core/types';
interface Pk{controller:GameController;store:typeof useGame;club:typeof useClub}
test('offline diving headers have their own controls and never affect PK records, rewards or practice settings',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const snapshot=()=>page.evaluate(()=>{const {store,club}=window.__pk as unknown as Pk;const g=store.getState(),p=club.getState().profile;return {records:g.records,settings:g.settings,coins:p.coins,rating:p.rating,wins:p.wins,losses:p.losses};});
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const before=await snapshot();await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice');await expect(screen).toBeVisible();await expect(screen).toContainText('Open goal');
  const cross=()=>page.evaluate(()=>{
    const d=((window.__pk as unknown as Pk).controller as unknown as {headerDrill:{feed:HeaderServe;from:Vec3;launch:Vec3;inputAt:number|null;result:string|null}}).headerDrill;
    return {feed:d.feed,from:d.from,launch:d.launch,inputAt:d.inputAt,result:d.result};
  });
  const retry=screen.getByRole('button',{name:'Retry same setup',exact:true});
  await expect(retry).toHaveCount(0);
  await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
  // No head contact: the incoming ball alone never counts as a goal.
  await expect(screen).toContainText('No forehead contact',{timeout:35000});
  await expect(screen.locator('.header-score')).toContainText('0/1');
  const hint=screen.locator('.header-timing-hint');
  await expect(hint).toContainText('Watch the cross');
  const previous=await cross();
  await expect(retry).toBeVisible();
  expect(await screen.locator('.header-serve-actions').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  // Repeat the actual incoming arc, without selecting another random cross.
  await retry.click();await expect(retry).toHaveCount(0);await expect(hint).toHaveCount(0);
  expect(await cross()).toEqual({...previous,inputAt:null,result:null});
  await expect(screen.locator('.header-score')).toContainText('0/1');
  // In software-rendered CI, wall-clock input latency is unpredictable.
  // Hold the real simulation at the central timing cue (without altering
  // its pose, collision or result), then use actual touch/keyboard input.
  await page.evaluate(({lead,pace})=>{
    const c=(window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number};result:string|null;inputAt:number|null};headerFrame:(real:number)=>void};
    const d=c.headerDrill,stop=d.feed.arrival-lead,frame=c.headerFrame.bind(c);
    c.headerFrame=(elapsed:number)=>{
      if(d!==c.headerDrill||d.inputAt!==null||d.result){c.headerFrame=frame;frame(elapsed);return;}
      if(d.time<stop)frame(Math.min(elapsed,Math.max(.012,(stop-d.time+.008)/pace)));
    };
  },{lead:HEADER_DIVE_CONTACT+.05,pace:HEADER_PRACTICE_PACE});
  await page.waitForFunction(lead=>{const d=((window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number}}}).headerDrill;return d.time>=d.feed.arrival-lead;},HEADER_DIVE_CONTACT+.05,{timeout:35000});
  if(isMobile)await screen.getByRole('button',{name:'Right',exact:true}).tap();else await page.keyboard.press('3');
  await expect(screen.locator('.header-score')).toContainText('1/2',{timeout:35000});
  await expect(hint).toHaveCount(0);
  await expect(retry).toBeVisible();
  await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
  expect((await cross()).feed).not.toEqual(previous.feed);
  await page.evaluate(()=>{(window.__pk as unknown as Pk).controller.interruptHeaderPractice();});
  await expect(retry).toHaveCount(0);
  await expect(screen).toContainText('Cross interrupted. Serve again.');
  await expect(screen.locator('.header-score')).toContainText('1/2');
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.getByRole('button',{name:/Diving header/})).toBeVisible();
  expect(await snapshot()).toEqual(before);
  await page.evaluate(() => window.__pk.controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect(page.locator('.hud')).toBeVisible();
  expect(await page.evaluate(()=>{const {controller,store}=window.__pk as unknown as Pk;const c=controller as unknown as {sim:{o:{world:{ball:{pos:{x:number;y:number;z:number}}}}}};return {screen:store.getState().screen,ball:c.sim.o.world.ball.pos};})).toEqual({screen:'play',ball:{x:0,y:.11,z:11}});
});

test('free diving headers coach early and late actions only after the actual missed contact',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:568});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice'),hint=screen.locator('.header-timing-hint'),retry=screen.getByRole('button',{name:'Retry same setup',exact:true});
  await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
  const pressAt=async(lead:number)=>{
    await page.evaluate(({lead,pace})=>{
      const c=(window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number};result:string|null;inputAt:number|null};headerFrame:(real:number)=>void};
      const d=c.headerDrill,stop=d.feed.arrival-lead,frame=c.headerFrame.bind(c);
      c.headerFrame=(elapsed:number)=>{
        if(d!==c.headerDrill||d.inputAt!==null||d.result){c.headerFrame=frame;frame(elapsed);return;}
        if(d.time<stop)frame(Math.min(elapsed,Math.max(.012,(stop-d.time+.008)/pace)));
      };
    },{lead,pace:HEADER_PRACTICE_PACE});
    await page.waitForFunction(lead=>{const d=((window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number}}}).headerDrill;return d.time>=d.feed.arrival-lead;},lead,{timeout:35000});
    await expect(hint).toHaveCount(0);
    if(isMobile)await screen.getByRole('button',{name:'Right',exact:true}).tap();else await page.keyboard.press('3');
    await expect(hint).toHaveCount(0);
  };
  await pressAt(HEADER_DIVE_CONTACT+.35);
  await expect(hint).toHaveText('Try diving later next time.',{timeout:35000});
  await expect(screen.locator('.header-score')).toContainText('0/1');
  for(const selector of ['.header-timing-hint','.header-serve-actions']){
    expect(await screen.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await retry.click();
  await pressAt(HEADER_DIVE_CONTACT-.3);
  await expect(hint).toHaveText('Try diving earlier next time.',{timeout:35000});
  await expect(screen.locator('.header-score')).toContainText('0/2');
  await retry.click();await expect(hint).toHaveCount(0);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.interruptHeaderPractice());
  await expect(hint).toHaveCount(0);
  await expect(screen.locator('.header-score')).toContainText('0/2');
});

test('free headers keep separate scores by pace while target challenges retain their original pace',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const {store,club}=window.__pk as unknown as Pk;const g=store.getState();return {settings:g.settings,records:g.records,profile:club.getState().profile};});
  const before=await snapshot();
  await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice'),pace=screen.locator('.header-pace-toggle'),header=screen.locator('header'),score=screen.locator('.header-score');
  const serve=screen.getByRole('button',{name:'Serve cross',exact:true}),retry=screen.getByRole('button',{name:'Retry same setup',exact:true});
  const challenge=screen.getByRole('button',{name:'5-cross challenge',exact:true}),free=screen.getByRole('button',{name:'Free shooting',exact:true});
  type HeaderClock={headerDrill:{time:number;feed:HeaderServe;inputAt:number|null};headerFrame(real:number):void;testFrame(real:number):void};
  // Freeze automatic elapsed time only; advance the real frame/physics method
  // in controlled steps so software-rendering latency cannot affect the test.
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as HeaderClock;c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as HeaderClock;c.testFrame(n);return {time:c.headerDrill.time,feed:c.headerDrill.feed};},n);
  const bounds=()=>screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height>=44;});});
  await expect(header).toContainText('Speed 75%');await expect(pace).toContainText('75%');expect(await bounds()).toBe(true);
  await serve.click();await expect(pace).toHaveCount(0);
  const slow=await step(.4);expect(Math.abs(slow.time-.3)).toBeLessThan(.01);
  await step(5);await expect(score).toContainText('0/1');
  await pace.click();await expect(pace).toContainText('100%');await expect(header).toContainText('Speed 75%');await expect(score).toContainText('0/1');
  // The old result stays at its real speed; retry preserves the cross geometry.
  await retry.click();await expect(header).toContainText('Speed 100%');await expect(pace).toHaveCount(0);await expect(score).toContainText('0/0');
  const fast=await step(.4);expect(Math.abs(fast.time-.4)).toBeLessThan(.01);expect(fast.feed).toEqual(slow.feed);
  await step(fast.feed.arrival-HEADER_DIVE_CONTACT-.05-fast.time+.005);
  if(isMobile)await screen.getByRole('button',{name:'Right',exact:true}).tap();else await page.keyboard.press('3');
  await step(5);await expect(score).toContainText('1/1');await expect(header).toContainText('Speed 100%');
  expect(await bounds()).toBe(true);
  await challenge.click();await expect(pace).toHaveCount(0);await expect(header).toContainText('Speed 75%');
  await serve.click();expect(Math.abs((await step(.4)).time-.3)).toBeLessThan(.01);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.interruptHeaderPractice());
  await expect(score).toContainText('0/0');
  await free.click();await expect(header).toContainText('Speed 100%');await expect(pace).toContainText('100%');await expect(score).toContainText('1/1');
  await pace.click();await expect(header).toContainText('Speed 75%');await expect(score).toContainText('0/1');
  await pace.click();await expect(header).toContainText('Speed 100%');await expect(score).toContainText('1/1');
  // A new visit starts in familiar 75% free mode; no PK or target best mutation.
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  expect(await snapshot()).toEqual(before);
  await page.getByRole('button',{name:/Diving header/}).click();await expect(header).toContainText('Speed 75%');await expect(score).toContainText('0/0');
});
