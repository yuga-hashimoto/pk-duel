import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
interface PK{controller:GameController;store:typeof useGame;club:typeof useClub}
interface C{freeKickDrill:FreeKickDrill;freeKickFrame(n:number):void;testFrame(n:number):void;rand:()=>number}
test('five free kicks prepare all physical positions, preserve a fixed sequence and isolate practice scores',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const p=window.__pk as unknown as PK;return {settings:p.store.getState().settings,records:p.store.getState().records,profile:p.club.getState().profile};});
  const before=await snapshot();await page.locator('.free-kick-entry').click();const screen=page.locator('.free-kick-practice');
  const challenge=screen.getByRole('button',{name:'5-kick challenge',exact:true}),free=screen.getByRole('button',{name:'Free shooting',exact:true});
  await expect(challenge).toBeVisible({timeout:2500});
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as C;c.rand=()=>.5;c.testFrame=c.freeKickFrame.bind(c);c.freeKickFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as C;c.testFrame(n);return {time:c.freeKickDrill.time,position:c.freeKickDrill.position,ball:c.freeKickDrill.ball.pos,result:c.freeKickDrill.result};},n);
  const hud=()=>page.evaluate(()=>(window.__pk as unknown as PK).store.getState().freeKickHud!);
  await challenge.click();await expect(challenge).toHaveAttribute('aria-pressed','true');
  const run=(await hud()).challenge!;expect(new Set(run.positions.slice(0,3)).size).toBe(3);
  await expect(screen.locator('.fk-positions')).toHaveCount(0);
  const kick=screen.getByRole('button',{name:'Run-up',exact:true});
  const choose=async()=>{await screen.getByRole('button',{name:'High Left',exact:true}).click();const power=screen.getByRole('slider',{name:'Power'});await power.press('Home');for(let j=0;j<5;j++)await power.press('ArrowRight');await screen.getByRole('group',{name:'Bend'}).getByRole('button',{name:/Left/}).click();};
  let goals=0;
  for(let i=0;i<5;i++){
    const spot=await step(0);expect(spot.position).toBe(run.positions[i]);expect(spot.ball.x).toBe(spot.position==='left'?-6:spot.position==='right'?6:0);
    await choose();await kick.click();await step(.2);
    await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptFreeKickPractice());
    expect((await hud()).challenge?.attempts).toBe(i);expect((await step(0)).position).toBe(spot.position);
    await kick.click();
    const ready=await step(Math.max(0,-.12-(await step(0)).time+.009));expect(ready.time).toBeGreaterThanOrEqual(-.12);
    if(i!==1){if(isMobile)await screen.getByRole('button',{name:'Shoot',exact:true}).tap();else await page.keyboard.press('Space');}
    const actual=await step(6);expect(actual.result).not.toBeNull();goals+=Number(actual.result?.outcome==='goal');
    await expect(screen.locator('header')).toContainText('Goals '+goals+'/'+(i+1));await expect(kick).toHaveCount(0);
    await expect(screen.locator('.fk-challenge-progress > span')).toHaveCount(5);
    expect((await hud()).challenge?.history[i]).toBe(actual.result?.outcome);
    if(i===0){await screen.getByRole('button',{name:/Review/}).click();await step(.4);await screen.locator('header .back').click();expect((await hud()).challenge?.attempts).toBe(1);}
    if(i<4)await screen.getByRole('button',{name:/Next/}).click();
  }
  expect(goals).toBeGreaterThan(0);await expect(screen.locator('.fk-personal-best')).toContainText('Best score: '+goals+'/5');await expect(screen.locator('footer p')).toContainText('Challenge complete!');
  await free.click();await expect(screen.locator('header')).toContainText('Goals 0/0');await challenge.click();await expect(screen.locator('header')).toContainText('Goals '+goals+'/5');
  await screen.getByRole('button',{name:'Play again',exact:true}).click();await expect(screen.locator('header')).toContainText('Goals 0/0');
  await expect(screen.locator('.fk-challenge-progress > [data-grade=pending]')).toHaveCount(5);
  expect(await screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('button,input')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5;});})).toBe(true);
  await screen.locator('header .back').click();expect(await snapshot()).toEqual({...before,settings:{...before.settings,freeKickBest:goals}});
  await page.reload();await page.waitForSelector('.title');await page.evaluate(()=>window.__pk.store.getState().set({screen:'solo'}));
  await page.locator('.free-kick-entry').click();await challenge.click();
  await expect(screen.locator('.fk-personal-best')).toContainText('Best score: '+goals+'/5');
  expect(await snapshot()).toEqual({...before,settings:{...before.settings,freeKickBest:goals}});
});
