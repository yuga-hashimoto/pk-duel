import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import {HEADER_DIVE_CONTACT,HEADER_PRACTICE_PACE,type HeaderAim} from '../src/core/headerDrill';
interface Pk{controller:GameController;store:typeof useGame;club:typeof useClub}
const label=(a:HeaderAim)=>a===-1?'Left':a===1?'Right':'Centre';
const advance=(page:Page)=>page.evaluate(()=>{
  const c=(window.__pk as unknown as Pk).controller as unknown as {headerFrame:(real:number)=>void};
  // Advance real fixed simulation steps, never set the result directly.
  c.headerFrame(5);
});
const currentLane=(page:Page)=>page.evaluate(()=>{
  const h=(window.__pk as unknown as Pk).store.getState().headerHud!;
  const run=h.challenge!;return run.lanes[run.attempts]!;
});
async function timedDive(page:Page,aim:HeaderAim,isMobile:boolean){
  // Hold the real simulated cross at its central cue so a slow CI frame
  // cannot decide whether the input arrives in the physical contact window.
  await page.evaluate(({lead,pace})=>{
    const c=(window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number};result:string|null;inputAt:number|null};headerFrame:(real:number)=>void};
    const d=c.headerDrill,stop=d.feed.arrival-lead,frame=c.headerFrame.bind(c);
    frame(Math.max(0,(stop-d.time)/pace));
    c.headerFrame=(elapsed:number)=>{
      if(d!==c.headerDrill||d.inputAt!==null||d.result){c.headerFrame=frame;frame(elapsed);return;}
      if(d.time<stop)frame(Math.min(elapsed,.012));
    };
  },{lead:HEADER_DIVE_CONTACT+.05,pace:HEADER_PRACTICE_PACE});
  await page.waitForFunction(lead=>{const d=((window.__pk as unknown as Pk).controller as unknown as {headerDrill:{time:number;feed:{arrival:number}}}).headerDrill;return d.time>=d.feed.arrival-lead;},HEADER_DIVE_CONTACT+.05);
  const button=page.locator('.header-directions').getByRole('button',{name:label(aim),exact:true});
  if(isMobile)await button.tap();else await button.click();
  await advance(page);
}
test('five real header crosses judge the visible lane, keep separate scores, and restart cleanly',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const snapshot=()=>page.evaluate(()=>{const {store,club}=window.__pk as unknown as Pk;const g=store.getState(),p=club.getState().profile;return {records:g.records,settings:g.settings,coins:p.coins,rating:p.rating,wins:p.wins,losses:p.losses};});
  await page.evaluate(()=>{const {controller,store}=window.__pk as unknown as Pk;controller.saveSettings({language:'en',tutorialDone:true});store.getState().set({screen:'solo'});});
  const before=await snapshot();expect(before.settings.headerTargetBest).toBeNull();await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice'),serve=screen.getByRole('button',{name:'Serve cross',exact:true}),free=screen.getByRole('button',{name:'Free shooting',exact:true}),challenge=screen.getByRole('button',{name:'5-cross challenge',exact:true}),score=screen.locator('.header-score'),marked=screen.locator('.header-target-lanes [data-target=true]');
  const progress=screen.locator('.header-target-progress'),cells=progress.locator('[data-grade]');
  const grades=()=>cells.evaluateAll(es=>es.map(e=>e.getAttribute('data-grade')));
  const empty=Array(5).fill('pending');
  await expect(free).toHaveAttribute('aria-pressed','true');await expect(progress).toHaveCount(0);
  await serve.click();await advance(page);await expect(score).toContainText('Goals 0/1');
  await challenge.click();await expect(score).toContainText('Target hits 0/0');
  await expect.poll(grades).toEqual(empty);
  expect(await progress.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await expect(cells.first()).toHaveAttribute('aria-label','Kick 1 · Not taken');
  const first=await currentLane(page);await expect(marked).toContainText(label(first));await serve.click();await timedDive(page,first,isMobile);
  await expect(score).toContainText('Target hits 1/1');await expect(screen.locator('.header-personal-best')).toHaveCount(0);await expect(screen.locator('footer [role=status]')).toContainText('Target hit!');
  await expect.poll(grades).toEqual(['hit','pending','pending','pending','pending']);
  await expect(cells.first()).toHaveAttribute('aria-label','Kick 1 · Target hit!');
  await expect(screen.getByRole('button',{name:'Retry same setup',exact:true})).toHaveCount(0);
  const second=await currentLane(page);await serve.click();await expect(marked).toContainText(label(second));
  const wrong:HeaderAim=second===1?-1:1;await timedDive(page,wrong,isMobile);
  await expect(score).toContainText('Target hits 1/2');await expect(screen.locator('footer [role=status]')).toContainText('Goal · Target missed');
  await expect(screen.locator('.header-crossed-lane')).toContainText(label(wrong));
  await expect.poll(grades).toEqual(['hit','wrongLane','pending','pending','pending']);
  await expect(cells.nth(1)).toHaveAttribute('aria-label','Kick 2 · Goal · Target missed');
  const third=await currentLane(page);await serve.click();
  await page.evaluate(()=>{(window.__pk as unknown as Pk).controller.interruptHeaderPractice();});
  await expect(score).toContainText('Target hits 1/2');await expect(marked).toContainText(label(third));
  expect((await snapshot()).settings.headerTargetBest).toBeNull();
  await expect.poll(grades).toEqual(['hit','wrongLane','pending','pending','pending']);
  await free.click();await expect(score).toContainText('Goals 0/1');await expect(progress).toHaveCount(0);await challenge.click();
  await expect(score).toContainText('Target hits 1/2');await expect(marked).toContainText(label(third));
  for(let n=3;n<=5;n++){await serve.click();await expect(screen.locator('.header-timing-hint')).toHaveCount(0);await advance(page);await expect(score).toContainText('Target hits 1/'+n);await expect(screen.locator('.header-timing-hint')).toContainText('No input');}
  await expect(screen.locator('footer [role=status]')).toContainText('Challenge complete!');
  await expect.poll(grades).toEqual(['hit','wrongLane','miss','miss','miss']);
  await expect(cells.nth(4)).toHaveAttribute('aria-label','Kick 5 · Target missed');
  await expect(serve).toHaveCount(0);
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: 1/5');
  expect((await snapshot()).settings.headerTargetBest).toBe(1);
  await screen.getByRole('button',{name:'Play again',exact:true}).click();
  await expect(challenge).toHaveAttribute('aria-pressed','true');await expect(score).toContainText('Target hits 0/0');
  await expect.poll(grades).toEqual(empty);
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: 1/5');
  await free.click();await expect(score).toContainText('Goals 0/1');
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  expect(await snapshot()).toEqual({...before,settings:{...before.settings,headerTargetBest:1}});
  await page.reload();await page.waitForSelector('.title');
  expect((await snapshot()).settings.headerTargetBest).toBe(1);
  await page.evaluate(()=>{(window.__pk as unknown as Pk).store.getState().set({screen:'solo'});});
  await page.getByRole('button',{name:/Diving header/}).click();await challenge.click();
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: 1/5');
});
