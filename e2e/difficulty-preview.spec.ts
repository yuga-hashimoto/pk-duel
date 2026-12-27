import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';

test('difficulty selection explains the real role-specific base settings on phones and desktop',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,difficulty:'amateur'}));
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:/^Goalkeeper$/}).click();
  const view=page.locator('.difficulty-preview'),keeper=view.locator('[data-difficulty-role="keeper"]'),shooter=view.locator('[data-difficulty-role="shooter"]');
  const choose=(name:string)=>page.locator('.levels button').filter({hasText:new RegExp('^'+name+'$')}).click();
  await expect(keeper).toContainText('660 ms');await expect(shooter).toHaveCount(0);
  await choose('Legend');
  await expect(keeper).toContainText('470 ms');await expect(keeper).toContainText('79–95 km/h');
  await expect(view).toContainText('Base values at 100% speed');
  expect(await view.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.panel header .back').click();
  await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await expect(keeper).toContainText('660 ms'); // independent practice difficulty
  await choose('Beginner');
  await expect(keeper).toContainText('760 ms');
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  await expect(keeper).toHaveCount(0);await expect(shooter).toContainText('60 ms after ideal');await expect(shooter).toContainText('420 ms');
  expect(await page.evaluate(()=>(window.__pk as unknown as {store:typeof useGame}).store.getState().settings.difficulty)).toBe('legend');
  await page.locator('.panel header .back').click();
  await page.locator('.panel .big').click();
  await expect(shooter).toContainText('31 ms after ideal');await expect(keeper).toContainText('470 ms');
});
