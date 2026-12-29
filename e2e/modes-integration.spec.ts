import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {GameView} from '../src/render/gameView';
import type {HeaderDrill} from '../src/core/headerDrill';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
interface PK {controller:GameController;store:typeof useGame;club:typeof useClub;view:GameView}
interface Modes {headerDrill:HeaderDrill|null;freeKickDrill:FreeKickDrill|null}
test('the three football modes coexist and switching modes does not leak a wall, a keeper state or competitive records',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const read=()=>page.evaluate(()=>{
    const {controller,store,club,view}=window.__pk as unknown as PK,c=controller as unknown as Modes,g=store.getState();
    return {screen:g.screen,header:g.headerHud?.guarded??false,free:!!g.freeKickHud,wall:!!view.scene.getObjectByName('free-kick-wall'),keeper:view.keeper?.root.visible,
      headerDrill:!!c.headerDrill,freeDrill:!!c.freeKickDrill,records:g.records,profile:club.getState().profile,settings:g.settings};
  });
  const before=await read();
  await expect(page.locator('.free-kick-entry')).toHaveCount(1);await expect(page.locator('.cross-finish-entry')).toHaveCount(1);await expect(page.locator('.header-practice-entry')).toHaveCount(1);
  await page.locator('.free-kick-entry').click();
  await expect(page.locator('.free-kick-practice')).toBeVisible();
  expect(await read()).toMatchObject({screen:'freeKickPractice',free:true,wall:true,keeper:true,headerDrill:false,freeDrill:true});
  await page.locator('.free-kick-practice').getByRole('button',{name:'Run-up',exact:true}).click();
  await expect(page.locator('.fk-timing')).toBeVisible();
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document,'hidden');document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.free-kick-practice').getByRole('button',{name:'Run-up',exact:true})).toBeVisible();
  await expect(page.locator('.free-kick-practice header')).toContainText('Goals 0/0');
  await page.locator('.free-kick-practice .back').click();
  await page.locator('.cross-finish-entry').click();
  await expect(page.locator('.header-practice')).toBeVisible();
  expect(await read()).toMatchObject({screen:'headerPractice',header:true,free:false,wall:false,keeper:true,headerDrill:true,freeDrill:false});
  await page.locator('.header-practice .back').click();
  await page.locator('.header-practice-entry').click();
  expect(await read()).toMatchObject({screen:'headerPractice',header:false,free:false,wall:false,keeper:false,headerDrill:true,freeDrill:false});
  await page.locator('.header-practice .back').click();
  await page.locator('.free-kick-entry').click();expect(await read()).toMatchObject({headerDrill:false,freeDrill:true,wall:true,keeper:true});
  await page.locator('.free-kick-practice .back').click();
  const after=await read();expect(after.profile).toEqual(before.profile);expect(after.records).toEqual(before.records);expect(after.settings).toEqual(before.settings);
  expect(after).toMatchObject({screen:'solo',headerDrill:false,freeDrill:false,wall:false,keeper:true});
  await page.evaluate(()=>window.__pk.controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect(page.locator('.hud')).toBeVisible();
  expect(await page.evaluate(()=>{const c=window.__pk.controller as unknown as {sim:{o:{world:{ball:{pos:{z:number}};touchedWall:boolean}}}};return {z:c.sim.o.world.ball.pos.z,wall:c.sim.o.world.touchedWall};})).toEqual({z:11,wall:false});
});
