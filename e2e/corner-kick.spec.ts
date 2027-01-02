import {expect,test} from '@playwright/test';
import type {HeaderDrill} from '../src/core/headerDrill';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';
import type {useGame} from '../src/app/store';

interface Pk {controller:GameController;club:typeof useClub;store:typeof useGame}
interface CornerController {headerDrill:HeaderDrill;headerFrame(real:number):void;testFrame(real:number):void;rand:()=>number}
test('a corner is taken from the arc, met in the box, counted over five and leaves PK records unchanged',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const {store,club}=window.__pk as unknown as Pk;const g=store.getState(),{cornerBest,...settings}=g.settings;return {cornerBest,rest:{settings,records:g.records,profile:club.getState().profile}};});
  const before=await snapshot();
  const entry=page.locator('.corner-entry');
  await expect(entry).toContainText('Corner kick');await expect(entry).not.toContainText('/5');
  await entry.click();
  const screen=page.locator('.header-practice'),score=screen.locator('.header-score');
  await expect(screen.locator('header')).toContainText('Corner kick');
  // Only the clock and the random feed are controlled; input, rendering and collisions are real.
  await page.evaluate(()=>{const c=(window.__pk as unknown as Pk).controller as unknown as CornerController;c.rand=()=>.5;c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};c.testFrame(0);});
  const drill=()=>page.evaluate(()=>{const d=((window.__pk as unknown as Pk).controller as unknown as CornerController).headerDrill;return {time:d.time,arrivalAt:d.arrivalAt,x:d.ball.pos.x,y:d.ball.pos.y,result:d.result};});
  const step=(seconds:number)=>page.evaluate(seconds=>{const c=(window.__pk as unknown as Pk).controller as unknown as CornerController;for(let left=seconds;left>1e-6;left-=.05)c.testFrame(Math.min(.05,left));},seconds);
  const until=async(beforeArrival:number)=>{const d=await drill();await step(d.arrivalAt-beforeArrival-d.time);};
  const fits=()=>screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&f.bottom<=innerHeight&&[...el.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height>=44&&b.scrollWidth<=b.clientWidth+1;});});
  expect(await fits()).toBe(true);
  await screen.locator('[data-side="-1"]').click();
  expect((await drill()).x).toBeLessThan(-33);expect((await drill()).y).toBeLessThan(.2);
  await screen.locator('[data-side="1"]').click();expect((await drill()).x).toBeGreaterThan(33);
  await screen.locator('[data-mode="guardedSet"]').click();
  await expect(screen.locator('[data-side="1"]')).toBeDisabled();
  expect(await fits()).toBe(true);
  for(let i=0;i<5;i++){
    if(i===3)await screen.locator('[data-finish="volley"]').click();
    await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
    const centre=screen.getByRole('button',{name:'Centre',exact:true});
    await expect(centre).toBeDisabled();
    expect((await drill()).x*(i%2?-1:1)).toBeGreaterThan(33);
    await step(1.4);await expect(centre).toBeEnabled();
    await until(i>=3?.38:.47);
    if(isMobile)await centre.tap();else await page.keyboard.press('2');
    await step(6);
    expect((await drill()).result).not.toBeNull();expect((await drill()).result).not.toBe('noContact');
    await expect(score).toContainText(`/${i+1}`);
    expect(await fits()).toBe(true);
  }
  await expect(screen.locator('footer p')).toContainText('Practice set complete');
  await screen.locator('.header-replay-button').click();await step(.4);
  await screen.locator('.header-replay-stop').click();await expect(score).toContainText('/5');
  await page.setViewportSize({width:812,height:375});await step(0);expect(await fits()).toBe(true);
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  const after=await snapshot();
  expect(before.cornerBest).toBeNull();expect(after.cornerBest).not.toBeNull();expect(after.rest).toEqual(before.rest);
  await expect(entry).toContainText(`${after.cornerBest}/5`);
});
