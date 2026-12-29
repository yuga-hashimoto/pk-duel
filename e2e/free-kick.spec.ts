import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
import type {GameView} from '../src/render/gameView';
interface Pk{controller:GameController;club:typeof useClub;view:GameView;store:typeof useGame}
test('free kicks use the actual 20m ball, physical wall and keeper; score and reset remain separate from PK',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const g=(window.__pk as unknown as Pk).store.getState(),p=(window.__pk as unknown as Pk).club.getState().profile;return {settings:g.settings,records:g.records,profile:p};});
  const before=await snapshot();await page.getByRole('button',{name:/Free kick/}).click();
  const screen=page.locator('.free-kick-practice');await expect(screen).toBeVisible();await expect(screen.locator('header')).toContainText('20 m');
  const state=()=>page.evaluate(()=>{const p=window.__pk as unknown as Pk,d=(p.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return {ball:d.ball.pos,wall:p.view.scene.getObjectByName('free-kick-wall')?.children.length,phase:d.phase,result:d.result,crossing:d.world.crossing,keeperDive:!!d.keeper.dive};});
  expect(await state()).toMatchObject({ball:{x:0,y:.11,z:20},wall:3,phase:'ready',keeperDive:false});
  expect(await screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&Array.from(el.querySelectorAll('button,input')).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5;});})).toBe(true);
  await screen.getByRole('button',{name:'High Left',exact:true}).click();
  const power=screen.getByRole('slider',{name:'Power',exact:true});await power.press('Home');for(let i=0;i<5;i++)await power.press('ArrowRight');
  await expect(screen.locator('.fk-power output')).toHaveText('25%');
  await screen.getByRole('group',{name:'Bend',exact:true}).getByRole('button',{name:/Left/}).click();
  const run=screen.getByRole('button',{name:'Run-up',exact:true});
  const shoot=screen.getByRole('button',{name:'Shoot',exact:true});
  const freezeInput=()=>page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller as unknown as {freeKickDrill:FreeKickDrill;freeKickFrame:(real:number)=>void};
    const d=c.freeKickDrill,frame=c.freeKickFrame.bind(c);let seenRun=false;
    c.freeKickFrame=(elapsed:number)=>{
      if(d.phase==='runup')seenRun=true;
      if(d!==c.freeKickDrill||seenRun&&(d.released||d.phase==='flight'||d.phase==='result')){c.freeKickFrame=frame;frame(elapsed);return;}
      if(d.phase!=='runup'||d.time<-.12)frame(d.phase==='runup'?Math.min(elapsed,Math.max(.012,-.12-d.time+.008)):elapsed);
    };
  });
  await freezeInput();await run.click();await page.waitForFunction(()=>{const d=((window.__pk as unknown as Pk).controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return d.phase==='runup'&&d.time>=-.12;});
  expect(await state()).toMatchObject({phase:'runup',keeperDive:false});
  if(isMobile)await shoot.tap();else await page.keyboard.press('Space');
  await expect(screen.locator('header')).toContainText('Goals 1/1',{timeout:35000});await expect(screen.locator('.fk-timing-feedback')).toContainText('No timing accuracy penalty');await expect(screen.locator('.fk-timing-feedback')).toContainText('Ideal: 100 ms before contact');expect(await state()).toMatchObject({phase:'result',result:{outcome:'goal',timingMs:expect.any(Number)},crossing:{x:expect.any(Number)}});
  await screen.getByRole('button',{name:'Low Left',exact:true}).click();
  await freezeInput();await run.click();await page.waitForFunction(()=>{const d=((window.__pk as unknown as Pk).controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return d.phase==='runup'&&d.time>=-.12;});
  if(isMobile)await shoot.tap();else await page.keyboard.press('Space');
  await expect(screen.locator('header')).toContainText('/2',{timeout:35000});expect((await state()).result?.wall).toBe(true);await expect(screen).toContainText('Hit the wall');
  await screen.getByRole('button',{name:/Review/}).click();
  const moment=screen.locator('.fk-key-moment');
  await expect(moment).toHaveAttribute('data-kind','wall');await moment.click();
  const shown=await page.evaluate(()=>{const c=window.__pk.controller as unknown as {freeKickTape:{keyMoment:{at:number}}};return Math.round(c.freeKickTape.keyMoment.at*1000);});
  await expect(screen.locator('.replay-scrubber input')).toHaveAttribute('aria-valuetext',shown+' ms');
  await screen.locator('header .back').click();await expect(screen.locator('header')).toContainText('/2');
  await run.click();await expect(screen.locator('.fk-timing')).toBeVisible();await expect(screen.locator('.fk-ideal-mark')).toBeVisible();
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.interruptFreeKickPractice());
  await expect(run).toBeVisible();await expect(screen.locator('header')).toContainText('/2');
  await screen.getByRole('button',{name:'Back',exact:true}).click();await expect(page.getByRole('button',{name:/Free kick/})).toBeVisible();
  expect(await page.evaluate(()=>!!(window.__pk as unknown as Pk).view.scene.getObjectByName('free-kick-wall'))).toBe(false);
  expect(await snapshot()).toEqual(before);
  await page.evaluate(()=>window.__pk.controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect(page.locator('.hud')).toBeVisible();
  expect(await page.evaluate(()=>{const c=window.__pk.controller as unknown as {sim:{o:{world:{ball:{pos:{z:number}};touchedWall:boolean}}}};return {z:c.sim.o.world.ball.pos.z,wall:c.sim.o.world.touchedWall};})).toEqual({z:11,wall:false});
});
