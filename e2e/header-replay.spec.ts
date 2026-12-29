import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import {HEADER_DIVE_CONTACT,HEADER_PRACTICE_PACE,type HeaderAim,type HeaderDrill} from '../src/core/headerDrill';
import type {HeaderReplayBuffer} from '../src/app/headerReplay';
import type {BallState,Pose} from '../src/core/types';
import type {GameView} from '../src/render/gameView';

interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
interface HeaderController {headerDrill:HeaderDrill;headerTape:HeaderReplayBuffer;headerPlayback:number|null;headerFrame(real:number):void;ball:BallState;view:Pick<GameView,'pose'|'camera'|'project'>;}
const finish=(page:Page)=>page.evaluate(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerFrame(5));
const label=(aim:HeaderAim)=>aim===-1?'Left':aim===1?'Right':'Centre';
async function boot(page:Page,isMobile:boolean){
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller:c,store,club}=window.__pk as unknown as PK;
    c.saveSettings({language:'en',tutorialDone:true});
    const state={profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};
    store.getState().set({screen:'solo'});return state;
  });
  await page.getByRole('button',{name:/Diving header/}).click();return before;
}
async function diveAtCue(page:Page,aim:HeaderAim,isMobile:boolean){
  await page.evaluate(({lead,pace})=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,d=c.headerDrill;
    const stop=(d as unknown as {feed:{arrival:number}}).feed.arrival-lead,frame=c.headerFrame.bind(c);
    frame(Math.max(0,(stop-d.time)/pace));
    c.headerFrame=(elapsed:number)=>{
      if(d!==c.headerDrill||d.inputAt!==null||d.result){c.headerFrame=frame;frame(elapsed);return;}
      if(d.time<stop)frame(Math.min(elapsed,.012));
    };
  },{lead:HEADER_DIVE_CONTACT+.05,pace:HEADER_PRACTICE_PACE});
  await page.waitForFunction(lead=>{
    const d=((window.__pk as unknown as PK).controller as unknown as HeaderController).headerDrill;
    return d.time>=(d as unknown as {feed:{arrival:number}}).feed.arrival-lead;
  },HEADER_DIVE_CONTACT+.05);
  const button=page.locator('.header-directions').getByRole('button',{name:label(aim),exact:true});
  if(isMobile)await button.tap();else await button.click();
  await finish(page);
}
const persistent=(page:Page)=>page.evaluate(()=>{
  const {store,club}=window.__pk as unknown as PK;return {profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};
});
const judged=(page:Page)=>page.evaluate(()=>{
  const {controller,store}=window.__pk as unknown as PK,c=controller as unknown as HeaderController,d=c.headerDrill,hud={...store.getState().headerHud!,replaying:false};
  return {hud,time:d.time,result:d.result,contact:d.contact?.time,ball:{...d.ball.pos},input:d.inputAt};
});

test('slow motion replays the recorded winning header without advancing the adjudicated world or counting again',async({page,isMobile})=>{
  const before=await boot(page,isMobile);
  const screen=page.locator('.header-practice'),review=screen.locator('.header-replay-button'),stop=screen.locator('.header-replay-stop'),serve=screen.getByRole('button',{name:'Serve cross',exact:true});
  await expect(review).toHaveCount(0);await serve.click();await expect(review).toHaveCount(0);
  await diveAtCue(page,-1,isMobile);
  await expect(screen.locator('.header-score')).toContainText('Goals 1/1');
  const initial=await judged(page);expect(initial.result).toBe('goal');
  await expect(review).toBeVisible();
  await review.click();await expect(stop).toBeFocused();
  await expect(screen.locator('footer [role=status]')).toContainText('50%');
  await expect(serve).toHaveCount(0);await expect(screen.locator('.header-mode')).toHaveCount(0);
  const sample=await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as PK,c=controller as unknown as HeaderController,d=c.headerDrill;
    const old={t:d.time,ball:{...d.ball.pos},cursor:c.headerPlayback!},original=c.view.pose.bind(c.view);
    const seen:{ball:BallState['pos'];root:Pose['root']}[]=[];
    c.view.pose=(p,k,b)=>{seen.push({ball:{...b.pos},root:[...p.root] as Pose['root']});original(p,k,b);};
    try{c.headerFrame(.4);}
    finally{c.view.pose=original;}
    // The same visible view receives the old ball/pose, not the adjudicated world.
    return {old,after:{t:d.time,ball:{...d.ball.pos},cursor:c.headerPlayback},seen:seen.at(-1)??null,active:store.getState().headerHud!.replaying};
  });
  expect(sample.active).toBe(true);expect(sample.after.t).toBe(sample.old.t);expect(sample.after.ball).toEqual(sample.old.ball);
  expect(sample.after.cursor!).toBeCloseTo(sample.old.cursor+.2);
  expect(sample.seen).not.toBeNull();expect(sample.seen!.ball).not.toEqual(sample.old.ball);
  const contact=screen.locator('.header-replay-contact'),toggle=screen.locator('.header-replay-toggle'),slider=screen.locator('input[type=range]');
  const input=screen.locator('.header-replay-input');
  await expect(input).toBeVisible();await input.click();await expect(toggle).toHaveText('Play');
  const inputFrame=await page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;
    c.headerFrame(.2);return {cursor:c.headerPlayback,recorded:c.headerTape.inputTime,accepted:c.headerDrill.inputAt,viewX:c.view.camera.position.x};
  });
  expect(inputFrame.cursor).toBe(inputFrame.accepted);expect(inputFrame.recorded).toBe(inputFrame.accepted);
  expect(inputFrame.viewX).toBeCloseTo(6.3);
  await expect(slider).toHaveAttribute('aria-label','Time (ms)');
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await slider.press('End');await expect(slider).toHaveValue('100');
  const end=await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as PK,c=controller as unknown as HeaderController;
    c.headerFrame(.2);
    const expected=structuredClone(c.ball);c.headerTape.sample(c.headerTape.end,structuredClone(c.headerDrill.pose),expected);
    return {cursor:c.headerPlayback,end:c.headerTape.end,drawn:{...c.ball.pos},expected:expected.pos,paused:store.getState().headerHud?.replayPaused};
  });
  expect(end.cursor).toBe(end.end);expect(end.paused).toBe(true);expect(end.drawn).toEqual(end.expected);
  if(isMobile){
    const rect=(await slider.boundingBox())!;await slider.tap({position:{x:rect.width/2,y:rect.height/2}});
    const middle=await page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;return c.headerPlayback!/c.headerTape.end;});
    expect(middle).toBeGreaterThan(.35);expect(middle).toBeLessThan(.65);
  }else{
    await slider.press('ArrowLeft');await expect(slider).toHaveValue('99');
  }
  await expect(contact).toBeVisible();await contact.click();await expect(toggle).toHaveText('Play');
  await page.waitForFunction(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,p=c.headerDrill.contact?.ball;
    return !!p&&Math.abs(c.view.camera.position.x-(p.x+3.45))<.01;
  });
  const frozen=await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as PK,c=controller as unknown as HeaderController,d=c.headerDrill,p=d.contact!.ball;
    const left=c.headerPlayback,world={t:d.time,ball:{...d.ball.pos}};
    c.headerFrame(.2);c.headerFrame(.2);
    return {left,right:c.headerPlayback,contact:d.contact!.time,before:world,after:{t:d.time,ball:{...d.ball.pos}},drawn:{...c.ball.pos},point:p,paused:store.getState().headerHud!.replayPaused,projected:c.view.project(p.x,p.y,p.z,{x:0,y:0})};
  });
  expect(frozen.paused).toBe(true);expect(frozen.left).toBe(frozen.contact);expect(frozen.right).toBe(frozen.contact);
  expect(frozen.before).toEqual(frozen.after);expect(frozen.drawn).toEqual(frozen.point);
  const width=(await page.viewportSize())!.width;
  expect(frozen.projected.x).toBeGreaterThan(width*.25);expect(frozen.projected.x).toBeLessThan(width*.75);
  for(const size of [page.viewportSize()!,{width:568,height:320}]){
    await page.setViewportSize(size);
    expect(await screen.locator('.header-review-actions').evaluate(el=>{
      const r=el.getBoundingClientRect();
      const header=el.closest('main')!.querySelector('header')!.getBoundingClientRect(),footer=el.closest('footer')!.getBoundingClientRect(),slider=el.closest('footer')!.querySelector('input')!.getBoundingClientRect();
      return header.bottom<footer.top&&slider.height>=44&&slider.left>=0&&slider.right<=innerWidth&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[...el.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
    })).toBe(true);
  }
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await toggle.click();await expect(toggle).toHaveText('Pause');
  await page.waitForFunction(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;
    return c.headerPlayback!==null&&c.headerPlayback>c.headerDrill.contact!.time;
  });
  await page.evaluate(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerFrame(20));
  await expect(stop).toHaveCount(0);await expect(slider).toHaveCount(0);await expect(review).toBeFocused();
  expect((await judged(page)).hud).toEqual(initial.hud);
  for(const size of [page.viewportSize()!,{width:568,height:320}]){
    await page.setViewportSize(size);
    expect(await screen.evaluate(el=>{
      const header=el.querySelector('header')!.getBoundingClientRect(),footer=el.querySelector('footer')!.getBoundingClientRect();
      return header.bottom<footer.top&&[...el.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height>=44;});
    })).toBe(true);
  }
  await review.click();await expect(stop).toBeVisible();
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  await expect(review).toBeFocused();expect((await judged(page)).hud).toEqual(initial.hud);
  expect(await persistent(page)).toEqual(before);
});

test('a missed cross and a judged challenge cross can be reviewed without reusing stale footage or changing progress',async({page,isMobile})=>{
  const before=await boot(page,isMobile);
  const screen=page.locator('.header-practice'),review=screen.locator('.header-replay-button'),stop=screen.locator('.header-replay-stop'),serve=screen.getByRole('button',{name:'Serve cross',exact:true});
  await serve.click();await finish(page);
  await expect(screen.locator('.header-score')).toContainText('Goals 0/1');
  await review.click();await expect(stop).toBeVisible();
  await expect(screen.locator('.header-replay-contact')).toHaveCount(0);
  await expect(screen.locator('.header-replay-input')).toHaveCount(0);
  await screen.locator('.header-replay-toggle').click();await expect(screen.locator('.header-replay-toggle')).toHaveText('Play');
  await stop.click();await expect(review).toBeFocused();
  // The old tape must be discarded on the actual retry click. Park the new
  // cross until a measured 100 ms frame, so slow CI browser round trips cannot
  // advance its simulation by another half-second before we inspect the tape.
  const measureRetry=await page.evaluateHandle(()=>{
    const {controller,store}=window.__pk as unknown as PK,c=controller as unknown as HeaderController;
    const frame=c.headerFrame.bind(c);
    c.headerFrame=(real:number)=>{if(store.getState().headerHud?.phase!=='cross')frame(real);};
    return ()=>{
      c.headerFrame=frame;frame(.1);
      return {start:c.headerTape.start,end:c.headerTape.end,time:c.headerDrill.time,contact:c.headerTape.contactTime};
    };
  });
  await screen.getByRole('button',{name:'Retry same setup',exact:true}).click();
  await expect(review).toHaveCount(0);
  const fresh=await measureRetry.evaluate(measure=>measure());await measureRetry.dispose();
  expect(fresh.start).toBe(0);expect(fresh.end).toBeGreaterThan(0);expect(fresh.end).toBeLessThan(.5);
  expect(fresh.end).toBeLessThanOrEqual(fresh.time);expect(fresh.contact).toBeNull();
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  await expect(review).toHaveCount(0);await expect(screen.locator('.header-score')).toContainText('Goals 0/1');
  await screen.getByRole('button',{name:'5-cross challenge',exact:true}).click();
  await serve.click();
  const aim=await page.evaluate(()=>{const h=(window.__pk as unknown as PK).store.getState().headerHud!;return h.challenge!.lanes[0]!;});
  await diveAtCue(page,aim,isMobile);
  const initial=await judged(page);await expect(screen.locator('.header-score')).toContainText('Target hits 1/1');
  await review.click();await expect(stop).toBeVisible();
  await page.evaluate(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerFrame(20));
  await expect(review).toBeFocused();
  expect((await judged(page)).hud).toEqual(initial.hud);expect(await persistent(page)).toEqual(before);
});


test('an early accepted but missed dive can freeze at the exact input and never exposes an invented contact',async({page,isMobile})=>{
  const before=await boot(page,isMobile);
  const screen=page.locator('.header-practice'),review=screen.locator('.header-replay-button');
  // Keep the physical cross running only until an intentionally early cue.
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,frame=c.headerFrame.bind(c);
    c.headerFrame=(real:number)=>{
      const d=c.headerDrill;
      if(d.inputAt!==null||d.result||!d.active){frame(real);return;}
      if(d.time<.16)frame(Math.min(real,.012));
    };
  });
  await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
  await page.waitForFunction(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerDrill.time>=.16);
  if(isMobile)await screen.locator('.header-directions').getByRole('button',{name:'Centre',exact:true}).tap();
  else await page.keyboard.press('2');
  await finish(page);await expect(screen.locator('.header-score')).toContainText('Goals 0/1');
  const initial=await judged(page);expect(initial.input).not.toBeNull();expect(initial.result).toBe('noContact');expect(initial.contact).toBeUndefined();
  await review.click();await expect(screen.locator('.header-replay-contact')).toHaveCount(0);
  await screen.locator('.header-replay-input').click();await expect(screen.locator('.header-replay-toggle')).toHaveText('Play');
  const snapshot=await page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;
    const before=c.headerPlayback;c.headerFrame(.4);c.headerFrame(.4);
    return {before,after:c.headerPlayback,input:c.headerTape.inputTime,actual:c.headerDrill.inputAt,ball:{...c.ball.pos}};
  });
  expect(snapshot.before).toBe(snapshot.actual);expect(snapshot.after).toBe(snapshot.actual);expect(snapshot.input).toBe(snapshot.actual);
  expect(snapshot.ball).not.toEqual(initial.ball);
  const slider=screen.locator('input[type=range]');
  await slider.press('Home');await expect(slider).toHaveValue('0');
  const first=await page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;c.headerFrame(.2);return {cursor:c.headerPlayback,drawn:{...c.ball.pos},start:c.headerTape.start};});
  expect(first.cursor).toBe(first.start);expect(first.drawn).not.toEqual(snapshot.ball);
  await slider.press('End');await expect(slider).toHaveValue('100');
  const last=await page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller as unknown as HeaderController;c.headerFrame(.2);return {cursor:c.headerPlayback,end:c.headerTape.end};});
  expect(last.cursor).toBe(last.end);
  await screen.locator('.header-replay-stop').click();await expect(review).toBeFocused();
  expect((await judged(page)).hud).toEqual(initial.hud);expect(await persistent(page)).toEqual(before);
});
