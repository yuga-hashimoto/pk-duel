import { expect,test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { useGame } from '../src/app/store';

interface Pk {controller:GameController;store:typeof useGame}

test('pause traps focus and does not let keyboard navigation operate the tutorial beneath it',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller;
    c.saveSettings({language:'en'});c.startTutorial('first');
  });
  await expect(page.locator('.tut')).toBeVisible();
  await page.locator('.pause').click();
  const dialog=page.getByRole('dialog',{name:'Paused'});
  await expect(dialog).toBeVisible();
  await expect(page.locator('.hud-content')).toHaveAttribute('inert','');
  const resume=dialog.locator('[data-primary]'),quit=dialog.getByRole('button',{name:'Quit to title',exact:true});
  await expect(resume).toBeFocused();
  const before=await page.evaluate(()=>window.__pk.controller.sim.t);
  await page.keyboard.press('ArrowUp');
  await expect(resume).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(quit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(resume).toBeFocused();
  expect(await page.evaluate(()=>window.__pk.controller.sim.t)).toBe(before);
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.hud-content')).not.toHaveAttribute('inert','');
  await expect(page.locator('.tut')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().paused)).toBe(false);
});
