import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';

interface Pk {controller:GameController;store:typeof useGame}
test('only live gameplay creates a recent performance measurement visible in graphics settings',async({page})=>{
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const initial=await page.evaluate(()=>(window.__pk as unknown as Pk).controller.gameplayPerformance);
  expect(initial).toBeNull();
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'amateur',patch:{},scale:1,marks:null,gaze:false,choose:true});
  });
  for(let i=0;i<3;i++){
    await page.waitForFunction(()=>{
      const {controller:c,store}=window.__pk as unknown as Pk;
      return c.gameplayPerformance!==null||store.getState().hud.outcome!==null;
    },null,{timeout:60_000});
    const enough=await page.evaluate(()=>(window.__pk as unknown as Pk).controller.gameplayPerformance!==null);
    if(enough)break;
    await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  }
  const measured=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.quit();store.getState().set({screen:'settings'});
    return c.gameplayPerformance;
  });
  expect(measured).not.toBeNull();
  expect(measured!.samples).toBeGreaterThanOrEqual(30);
  expect(measured!.fps).toBeGreaterThan(0);
  await expect(page.locator('.quality-measurement')).toContainText(`${Math.round(measured!.fps)} FPS`);
  await expect(page.locator('.quality-measurement')).toContainText(`${measured!.p95Ms.toFixed(1)} ms`);
});
