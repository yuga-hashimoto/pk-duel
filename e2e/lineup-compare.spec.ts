import { expect, test } from '@playwright/test';

test('selecting a squad slot previews player tradeoffs and allows a confirmed swap only', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(() => {
    window.__pk.controller.saveSettings({ language: 'ja', tutorialDone: true });
    window.__pk.store.getState().set({ screen: 'team' });
  });
  const squad = page.locator('.squad button');
  await expect(squad).toHaveCount(6);
  const players = () => squad.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
  const initial = await players();
  await squad.nth(1).click();
  const card = page.locator('.album button').filter({ has: page.locator('img[src*="/sato.webp"]') });
  await card.click();
  await expect(page.locator('.lineup-compare')).toContainText('#1');
  await expect(page.locator('.figure-delta')).toHaveCount(6);
  await page.locator('.detail .back').click();
  expect(await players()).toEqual(initial);
  await expect(squad.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await card.click();
  await expect(page.locator('.lineup-compare')).toBeVisible();
  expect(await page.locator('.detail section').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'チームに入れる' }).click();
  await expect(squad.nth(1).locator('img')).toHaveAttribute('src', initial[2]!);
  expect(await players()).toEqual([initial[0], initial[2], initial[1], ...initial.slice(3)]);
});
