import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';

test('settings expose essential controls while making optional appearance a closed, usable disclosure',async({page})=>{
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller,store}=window.__pk;
    controller.saveSettings({language:'en',tutorialDone:true,foot:'left',ambience:'auto'});
    store.getState().set({screen:'settings'});
  });
  const panel=page.locator('.panel');
  const appearance=panel.locator('details.settings-appearance');
  const weather=appearance.getByRole('group',{name:'Time and weather',exact:true});
  await expect(panel.getByRole('group',{name:'Kicking foot'})).toHaveCount(0);
  await expect(panel.getByRole('group',{name:'Graphics',exact:true})).toBeVisible();
  await expect(panel.getByRole('group',{name:'Camera shake',exact:true})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Profile',exact:true})).toBeVisible();
  await expect(panel.locator('.legal a')).toHaveCount(3);
  await expect(weather).toBeHidden();
  // Closed appearance controls must have no geometry, not just be visually
  // clipped by the native disclosure. They must not collide with hit testing.
  const hiddenRects=()=>appearance.locator('.settings-appearance-content button').evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().width));
  expect(await hiddenRects()).toEqual([0,0,0,0,0]);
  const summary=appearance.locator('summary');
  await summary.click();
  await expect(weather).toBeVisible();
  await weather.getByRole('button',{name:'Night',exact:true}).click();
  await expect(weather.getByRole('button',{name:'Night',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>{const {foot,ambience}=(window.__pk.store as unknown as typeof useGame).getState().settings;return {foot,ambience};})).toEqual({foot:'left',ambience:'night'});
  const body=panel.locator('.body');
  expect(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await summary.click();
  await expect(weather).toBeHidden();
  expect((await hiddenRects()).every(width=>width===0)).toBe(true);
});
