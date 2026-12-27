import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';

test('opponent selection shows authentic CPU tendencies beside either role on narrow mobile and desktop', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:/ゴールキーパー|Goalkeeper/}).click();
  const scout = page.locator('.opponent-scout'), vega = page.locator('[data-opponent="vega"]');
  await expect(scout).toHaveCount(0);
  await vega.click();
  await expect(scout).toBeVisible();
  await expect(scout).toContainText(/強打88%|Power88%/);
  await expect(scout).toContainText(/フォーム 全力疾走助走 長い|Form Full SprintRun-up Long/);
  expect(await scout.evaluate(el=>el.previousElementSibling?.getAttribute('data-opponent'))).toBe('vega');
  expect(await scout.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.panel header .back').click();
  await page.locator('.modes button').filter({hasText:/シューター|Shooter/}).click();
  const brandt=page.locator('[data-opponent="brandt"]');
  await brandt.click();
  await expect(scout).toContainText(/早く飛ぶ85%|Dive early85%/);
  expect(await scout.evaluate(el=>el.previousElementSibling?.getAttribute('data-opponent'))).toBe('brandt');
  await page.locator('.players button').first().click();
  await expect(scout).toHaveCount(0);
  await brandt.click();
  await page.locator('.panel footer .big').click();
  await expect.poll(()=>page.evaluate(()=>(window.__pk.controller.sim as unknown as KickSim).o.keeper.id)).toBe('brandt');
});
