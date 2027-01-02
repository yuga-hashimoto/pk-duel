import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {HeaderDrill} from '../src/core/headerDrill';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface PK{controller:GameController;store:typeof useGame;club:typeof useClub}
interface Clock{headerDrill:HeaderDrill;headerFrame(n:number):void;testFrame(n:number):void;rand:()=>number}
test('five volley crosses precommit feeds, count physical boot contact goals and preserve a separate best',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:640,height:360});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const p=window.__pk as unknown as PK;return {settings:p.store.getState().settings,records:p.store.getState().records,profile:p.club.getState().profile};});
  const before=await snapshot();await page.locator('.cross-finish-entry').click();
  const screen=page.locator('.header-practice'),header=screen.getByRole('button',{name:'Diving header',exact:true}),volley=screen.getByRole('button',{name:'Volley',exact:true}),challenge=screen.getByRole('button',{name:'5-cross challenge',exact:true}),serve=screen.getByRole('button',{name:'Serve cross',exact:true}),score=screen.locator('.header-score');
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as Clock;c.rand=()=>.5;c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as Clock;c.testFrame(n);return {ball:c.headerDrill.ball.pos,result:c.headerDrill.result,boot:c.headerDrill.contact?.boot??null};},n);
  await challenge.click();const headingRun=await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge);
  await volley.click();await expect(score).toContainText('0/0');await challenge.click();
  await expect(screen.locator('header')).toContainText('Volley');await expect(challenge).toHaveAttribute('aria-pressed','true');await expect(volley).toHaveAttribute('aria-pressed','false');
  const run=await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.volleyChallenge!);
  expect(new Set(run.feeds.slice(0,3).map(f=>f.guard)).size).toBe(3);expect(run.attempts).toBe(0);
  await serve.click();const first=await step(.2);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());await serve.click();expect(await step(.2)).toEqual(first);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  let goals=0;
  for(let i=0;i<5;i++){
    await serve.click();await step(run.feeds[i]!.arrival-.35);
    if(i!==1){const aim=i===2?'Centre':run.feeds[i]!.guard===1?'Left':'Right';
      if(isMobile)await screen.getByRole('button',{name:aim,exact:true}).tap();else await page.keyboard.press(aim==='Left'?'1':aim==='Centre'?'2':'3');}
    const actual=await step(6);expect(actual.result).not.toBeNull();expect(actual.boot!==null).toBe(i!==1);
    if(i===1){expect(actual.result).toBe('noContact');await expect(screen.locator('footer p')).toContainText('No boot contact');}
    if(i===2)expect(actual.result).toBe('saved');
    goals+=Number(actual.result==='goal');await expect(score).toContainText('Goals '+goals+'/'+(i+1));
    await expect(screen.locator('.header-retry')).toHaveCount(0);await expect(screen.locator('.header-target-progress>span')).toHaveCount(5);
    if(i===0){await screen.locator('.header-replay-button').click();await screen.locator('.header-replay-contact').click();await step(0);await expect(screen.locator('.header-replay-contact')).toContainText('Volley');await screen.locator('.header-replay-stop').click();await expect(score).toContainText('Goals '+goals+'/1');}
  }
  expect(goals).toBeGreaterThan(0);await expect(screen.locator('.header-personal-best')).toContainText('Best score: '+goals+'/5');await expect(screen.locator('footer p')).toContainText('Challenge complete!');
  expect(await screen.evaluate(el=>el.querySelector('header')!.getBoundingClientRect().bottom<el.querySelector('footer')!.getBoundingClientRect().top)).toBe(true);
  await header.click();await expect(score).toContainText('0/0');await challenge.click();
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().headerHud!.guardedChallenge)).toEqual(headingRun);
  await volley.click();await expect(score).toContainText('0/0');await challenge.click();await expect(score).toContainText(goals+'/5');
  await screen.getByRole('button',{name:'Play again',exact:true}).click();await expect(score).toContainText('0/0');
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: '+goals+'/5');
  await screen.locator('.back').click();expect(await snapshot()).toEqual({...before,settings:{...before.settings,volleyCrossBest:goals}});
  await page.reload();await page.waitForSelector('.title');await page.evaluate(()=>window.__pk.store.getState().set({screen:'solo'}));await page.locator('.cross-finish-entry').click();await volley.click();await challenge.click();
  await expect(screen.locator('.header-personal-best')).toContainText('Best score: '+goals+'/5');
});
