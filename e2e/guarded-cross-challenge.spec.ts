import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {HeaderDrill} from '../src/core/headerDrill';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface PK{controller:GameController;store:typeof useGame;club:typeof useClub}
interface C{headerDrill:HeaderDrill;headerFrame(n:number):void;testFrame(n:number):void;rand:()=>number}
test('five guarded crosses use committed varied feeds, count actual goals, support review and restart without changing other scores',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const p=window.__pk as unknown as PK;return {settings:p.store.getState().settings,records:p.store.getState().records,profile:p.club.getState().profile};});
  const before=await snapshot();await page.locator('.cross-finish-entry').click();const screen=page.locator('.header-practice');
  const challenge=screen.getByRole('button',{name:'5-cross challenge',exact:true}),free=screen.getByRole('button',{name:'Diving header',exact:true});
  await expect(challenge).toBeVisible({timeout:2500});
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as C;c.rand=()=>.5;c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as C;c.testFrame(n);return {time:c.headerDrill.time,ball:c.headerDrill.ball.pos,keeper:c.headerDrill.keeperPose.root,result:c.headerDrill.result};},n);
  await challenge.click();await expect(challenge).toHaveAttribute('aria-pressed','true');
  await expect(screen.locator('header')).toContainText('Speed 100%');await expect(screen.locator('.header-target')).toHaveCount(0);await expect(screen.locator('.header-score')).toContainText('Goals 0/0');
  const feeds=await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge!.feeds);
  expect(new Set(feeds.slice(0,3).map(f=>f.guard)).size).toBe(3);
  const serve=screen.getByRole('button',{name:'Serve cross',exact:true});await serve.click();const first=await step(.2);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());await expect(screen.locator('.header-score')).toContainText('0/0');
  await serve.click();expect(await step(.2)).toEqual(first);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  let goals=0;
  for(let i=0;i<5;i++){
    await serve.click();await expect(screen.locator('.header-guard-review')).toHaveCount(0);await expect(screen.locator('.header-timing-hint')).toHaveCount(0);await step(feeds[i]!.arrival-.47);
    if(i!==1){const aim=feeds[i]!.guard===1?'Left':'Right';if(isMobile)await screen.getByRole('button',{name:new RegExp(aim)}).tap();else await page.keyboard.press(aim==='Left'?'1':'3');}
    const actual=await step(6);expect(actual.result).not.toBeNull();const compare=screen.locator('.header-guard-review');await expect(compare).toHaveAttribute('data-keeper',String(feeds[i]!.guard));await expect(compare).toHaveAttribute('data-aim',i===1?'none':String(feeds[i]!.guard===1?-1:1));goals+=Number(actual.result==='goal');
    if(i===1)await expect(screen.locator('.header-timing-hint')).toContainText('No input');else if(actual.result!=='noContact')await expect(screen.locator('.header-timing-hint')).toHaveCount(0);
    await expect(screen.locator('.header-score')).toContainText('Goals '+goals+'/'+(i+1));await expect(screen.locator('.header-retry')).toHaveCount(0);
    expect(await screen.locator('.header-target-progress > span').count()).toBe(5);
  }
  expect(goals).toBeGreaterThan(0);await expect(screen.locator('.header-personal-best')).toContainText('Best score: '+goals+'/5');await expect(screen.locator('footer p')).toContainText('Challenge complete!');
  await expect(serve).toHaveCount(0);const history=await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge);
  await screen.locator('.header-replay-button').click();await step(.4);await screen.locator('.header-replay-stop').click();
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge)).toEqual(history);
  await free.click();await expect(screen.locator('.header-score')).toContainText('Goals 0/0');await challenge.click();await expect(screen.locator('.header-score')).toContainText('Goals '+goals+'/5');
  await screen.getByRole('button',{name:'Play again',exact:true}).click();await expect(screen.locator('.header-score')).toContainText('Goals 0/0');
  await expect(screen.locator('.header-target-progress > [data-grade=pending]')).toHaveCount(5);
  expect(await screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5;});})).toBe(true);
  await screen.locator('header .back').click();expect(await snapshot()).toEqual({...before,settings:{...before.settings,guardedCrossBest:goals}});
  await page.reload();await page.waitForSelector('.title');await page.evaluate(()=>window.__pk.store.getState().set({screen:'solo'}));
  await page.locator('.cross-finish-entry').click();await challenge.click();
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: '+goals+'/5');
  expect(await snapshot()).toEqual({...before,settings:{...before.settings,guardedCrossBest:goals}});
});

test('guarded cross challenge coaches mistimed attempts only after the verdict and clears feedback on restart or interruption',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:640,height:360});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  await page.locator('.cross-finish-entry').click();const screen=page.locator('.header-practice'),hint=screen.locator('.header-timing-hint');
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as C;c.rand=()=>.5;c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as C;c.testFrame(n);return c.headerDrill.result;},n);
  await screen.getByRole('button',{name:'5-cross challenge',exact:true}).click();
  const serve=screen.getByRole('button',{name:'Serve cross',exact:true});
  const feeds=await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge!.feeds);
  for(const [i,lead,feedback] of [[0,.97,'Try diving later next time.'],[1,.12,'Try diving earlier next time.']] as const){
    await serve.click();await expect(hint).toHaveCount(0);await step(feeds[i]!.arrival-lead);
    if(isMobile)await screen.getByRole('button',{name:'Right',exact:true}).tap();else await page.keyboard.press('3');
    await expect(hint).toHaveCount(0);expect(await step(6)).toBe('noContact');
    await expect(hint).toHaveText(feedback);await expect(screen.locator('.header-score')).toContainText('Goals 0/'+(i+1));
    expect(await screen.evaluate(el=>el.querySelector('header')!.getBoundingClientRect().bottom<el.querySelector('footer')!.getBoundingClientRect().top)).toBe(true);
    await screen.locator('.header-replay-button').click();await expect(hint).toHaveCount(0);await screen.locator('.header-replay-stop').click();await expect(hint).toHaveText(feedback);
  }
  await serve.click();await expect(hint).toHaveCount(0);await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  await expect(hint).toHaveCount(0);await expect(screen.locator('.header-score')).toContainText('Goals 0/2');
});
