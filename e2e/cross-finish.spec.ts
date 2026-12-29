import {expect,test} from '@playwright/test';
import type {HeaderDrill} from '../src/core/headerDrill';
import type {GameController} from '../src/app/controller';
import type {HeaderReplayBuffer} from '../src/app/headerReplay';
import type {useClub} from '../src/app/club';
import type {useGame} from '../src/app/store';
import type {Pose} from '../src/core/types';

interface Pk {controller:GameController;club:typeof useClub;store:typeof useGame}
interface CrossController {
  headerDrill:HeaderDrill;
  headerTape:HeaderReplayBuffer;
  headerFrame(real:number):void;
  testFrame(real:number):void;
  rand:()=>number;
  view:{keeper:{root:{visible:boolean}}};
  outK:Pose;
  world:{touchedKeeper:boolean;outcome:string|null};
}
test('guarded cross finishing reads a visible goalkeeper, saves physically, scores the open side, and leaves PK records unchanged',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const {store,club}=window.__pk as unknown as Pk;const g=store.getState();return {settings:g.settings,records:g.records,profile:club.getState().profile};});
  const before=await snapshot();
  await page.getByRole('button',{name:/Cross finishing/}).click();
  const screen=page.locator('.header-practice'),score=screen.locator('.header-score');
  await expect(screen.locator('header')).toContainText('Cross finishing');
  await expect(screen.locator('header')).toContainText('Speed 100%');
  await expect(screen.getByRole('button',{name:'5-cross challenge',exact:true})).toHaveAttribute('aria-pressed','false');
  // Control only random serve selection and elapsed time. The actual rendering,
  // player input and physical collision paths are left intact.
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller as unknown as CrossController;
    const values=[.2,.375,.01];c.rand=()=>values.shift()??.2;
    c.testFrame=c.headerFrame.bind(c);c.headerFrame=()=>{};
  });
  const step=(n:number)=>page.evaluate(n=>{const c=(window.__pk as unknown as Pk).controller as unknown as CrossController;c.testFrame(n);return {time:c.headerDrill.time,root:c.headerDrill.keeperPose.root,visible:c.view.keeper.root.visible,result:c.headerDrill.result,contact:!!c.headerDrill.contact,touch:c.world.touchedKeeper,outcome:c.world.outcome};},n);
  await screen.getByRole('button',{name:'Serve cross',exact:true}).click();
  const waiting=await step(.93);
  expect(waiting.visible).toBe(true);expect(waiting.root[0]).toBeLessThan(-.3);expect(waiting.result).toBeNull();await expect(screen.locator('.header-guard-review')).toHaveCount(0);
  if(isMobile)await screen.getByRole('button',{name:'Left',exact:true}).tap();else await page.keyboard.press('1');
  const blocked=await step(6);expect(blocked.result).toBe('saved');expect(blocked.contact).toBe(true);expect(blocked.touch).toBe(true);expect(blocked.outcome).toBe('saved');
  await expect(screen.locator('footer p')).toContainText('Saved');await expect(score).toContainText('0/1');
  const compare=screen.locator('.header-guard-review');
  await expect(compare).toContainText('Keeper dive command: Left');await expect(compare).toContainText('Shot aim: Left');
  const bounds=()=>screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height>=44;});});
  expect(await bounds()).toBe(true);
  await screen.locator('.header-replay-button').click();await step(.4);
  const replayRoot=await page.evaluate(()=>{const c=(window.__pk as unknown as Pk).controller as unknown as CrossController;return c.outK.root;});
  expect(replayRoot[0]).toBeLessThan(-.3);
  expect(replayRoot[1]).toBeGreaterThan(.6);
  await screen.locator('.header-replay-input').click();await step(0);
  const inputRoot=await page.evaluate(()=>{const c=(window.__pk as unknown as Pk).controller as unknown as CrossController;return c.outK.root;});
  expect(inputRoot).toEqual(waiting.root);
  await screen.locator('.header-replay-stop').click();
  await expect(score).toContainText('0/1');await expect(compare).toHaveAttribute('data-aim','-1');
  await screen.getByRole('button',{name:'Retry same setup',exact:true}).click();
  const retry=await step(.93);expect(retry.root[0]).toBeCloseTo(waiting.root[0],4);await expect(compare).toHaveCount(0);
  if(isMobile)await screen.getByRole('button',{name:'Right',exact:true}).tap();else await page.keyboard.press('3');
  const open=await step(6);expect(open.result).toBe('goal');expect(open.contact).toBe(true);expect(open.touch).toBe(false);
  await expect(score).toContainText('1/2');await expect(compare).toContainText('Keeper dive command: Left');await expect(compare).toContainText('Shot aim: Right');expect(await bounds()).toBe(true);
  await page.setViewportSize({width:640,height:360});expect(await bounds()).toBe(true);
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  expect(await snapshot()).toEqual(before);
  await page.getByRole('button',{name:/Diving header/}).click();
  await expect(screen.locator('header')).toContainText('Open goal');
  expect((await step(0)).visible).toBe(false);await expect(score).toContainText('0/0');
});
