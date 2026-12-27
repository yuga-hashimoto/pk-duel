import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';
import type {Scenario} from '../src/app/scenarios';
interface Pk {controller:{scenario:Scenario};store:typeof useGame}

test('a last-manual-practice shortcut appears only after starting, persists, and repeats the exact drill settings',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({tutorialDone:true,language:'en',difficulty:'world'}));
  await page.locator('.solo-line').click();
  const repeat=page.locator('.last-practice');
  await expect(repeat).toHaveCount(0);
  if(isMobile)for(const name of ['Shooter','Goalkeeper','Drills','Tutorial']){
    const mode=page.locator('.modes button').filter({hasText:new RegExp('^'+name+'$')});
    await expect(mode).toBeInViewport({ratio:1});
  }
  await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  const pick=(group:string,name:string)=>page.getByRole('group',{name:group,exact:true}).getByRole('button',{name,exact:true}).click();
  await pick('Kicks','5');await pick('Role','Goalkeeper');await pick('Drill objective','Read the direction');await pick('Speed','50%');
  await page.locator('.levels button').filter({hasText:/^Pro$/}).click();
  await page.locator('[data-opponent="vega"]').click();await page.locator('.panel footer .big').click();
  await expect(page.locator('.practice-progress')).toBeVisible();
  await page.locator('.pause').click();await page.getByRole('button',{name:'Quit to title',exact:true}).click();
  await page.reload();await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await expect(repeat).toContainText('Repeat last drill');
  await expect(repeat).toContainText('Pro');await expect(repeat).toContainText('50%');await expect(repeat).toContainText('Read the direction');await expect(repeat).toContainText('Kicks 5');
  await repeat.click();await expect(page.locator('.practice-progress')).toContainText('Correct reads 0/0');
  const state=await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as Pk,g=store.getState();
    return {scenario:controller.scenario,started:g.settings.practiceStarted,difficulty:g.settings.difficulty,records:g.records.length};
  });
  expect(state).toMatchObject({scenario:{human:'keeper',shooter:'vega',difficulty:'pro',scale:.5,readDrill:true,manualRecord:true,limit:5},started:true,difficulty:'world',records:0});
});
