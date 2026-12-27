import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';
import {COURSES} from '../src/app/scenarios';

test('a returning player chooses an individual motion lesson without replaying the full tutorial',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();
  const toggle=page.locator('.lesson-select-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(page.locator('[data-lesson-step]')).toHaveCount(COURSES.full.length);
  await expect(page.locator('[data-lesson-step="0"]')).toContainText('Demo');
  const bait=page.locator('[data-lesson-step="8"]');await expect(bait).toContainText('Bait the shooter');
  expect(await page.locator('.lesson-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await bait.click();
  await expect(page.locator('.tut h3')).toHaveText('Bait the shooter');
  await expect(page.locator('.tut small')).toHaveText('9 / 10');
  expect(await page.evaluate(()=>{
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    return {course:g.hud.tutorial?.course,step:g.hud.tutorial?.step,role:g.hud.role,mode:g.hud.mode,records:g.records.length};
  })).toEqual({course:'full',step:8,role:'keeper',mode:'tutorial',records:0});
});
