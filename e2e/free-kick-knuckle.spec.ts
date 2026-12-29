import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
import type {Wobble} from '../src/core/ball';
interface PK{controller:GameController;store:typeof useGame;club:typeof useClub}
interface C{freeKickDrill:FreeKickDrill;freeKickFrame(real:number):void;testFrame(real:number):void}
test('knuckle free kick has a real zero-spin turbulent flight and is available on compact controls',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const p=window.__pk as unknown as PK;return {settings:p.store.getState().settings,records:p.store.getState().records,profile:p.club.getState().profile};});
  const before=await snapshot();
  await page.locator('.free-kick-entry').click();
  const screen=page.locator('.free-kick-practice'),knuckle=screen.getByRole('button',{name:'Knuckle',exact:true});
  await expect(knuckle).toBeVisible();await knuckle.click();await expect(knuckle).toHaveAttribute('aria-pressed','true');
  const fits=()=>screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('button,input')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5;});});
  expect(await fits()).toBe(true);
  await page.setViewportSize({width:640,height:360});expect(await fits()).toBe(true);
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as C;c.testFrame=c.freeKickFrame.bind(c);c.freeKickFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>{const c=window.__pk.controller as unknown as C;c.testFrame(n);const d=c.freeKickDrill;return {phase:d.phase,time:d.time,curve:d.selection.curve,spin:d.ball.spin,wobble:(d.world as unknown as {wobble:Wobble|null}).wobble,result:d.result,physical:d.world.outcome};},n);
  await screen.getByRole('button',{name:'High Left',exact:true}).click();
  await screen.getByRole('button',{name:'Run-up',exact:true}).click();
  const t=await step(0);await step(Math.max(0,-.12-t.time+.009));
  if(isMobile)await screen.getByRole('button',{name:'Shoot',exact:true}).tap();else await page.keyboard.press('Space');
  const flight=await step(.16);
  expect(flight).toMatchObject({phase:'flight',curve:'knuckle',spin:{x:0,y:0,z:0},wobble:{freq:2}});
  const result=await step(8);expect(result.result).not.toBeNull();expect(result.result?.outcome).toBe(result.physical);
  await expect(screen.locator('header')).toContainText('/1');
  await screen.locator('header .back').click();expect(await snapshot()).toEqual(before);
});
