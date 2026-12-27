import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'saveSettings'> &{sim:KickSim};store:typeof useGame}

test('scouting leads directly to the same opponent drill and returns to the unchanged match setup',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Goalkeeper$/}).click();
  const vega=page.locator('[data-opponent="vega"]');
  await vega.click();
  const scout=page.locator('.opponent-scout');
  await expect(scout.locator('.scout-practice')).toContainText('Practice this opponent');
  expect(await scout.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const before=await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().settings.practice);
  await scout.locator('.scout-practice').click();
  await expect(page.locator('.practice-progress')).toBeVisible();
  const drill=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,g=store.getState();
    return {opponent:c.sim.o.shooter.id,mode:g.hud.mode,difficulty:g.hud.difficulty,records:g.records.length,practice:g.settings.practice};
  });
  expect(drill).toEqual({opponent:'vega',mode:'practice',difficulty:'pro',records:0,practice:before});
  await page.locator('.pause').click();
  await expect(page.getByRole('dialog',{name:'Pause'}).getByRole('button',{name:'Back to match setup'})).toBeVisible();
  await page.getByRole('button',{name:'Back to match setup',exact:true}).click();
  await expect(page.locator('.panel h2')).toHaveText('Goalkeeper');
  await expect(vega).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.levels button[aria-pressed=true]')).toHaveText('Pro');
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.pause')).toBeVisible();
  const match=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,g=store.getState();
    return {opponent:c.sim.o.shooter.id,mode:g.hud.mode,difficulty:g.hud.difficulty,records:g.records.length};
  });
  expect(match).toEqual({opponent:'vega',mode:'keeper',difficulty:'pro',records:0});
  await page.locator('.pause').click();
  await expect(page.getByRole('button',{name:'Back to match setup',exact:true})).toHaveCount(0);
});
