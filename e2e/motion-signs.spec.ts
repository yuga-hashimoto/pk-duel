import { expect, test } from '@playwright/test';

interface MarkerView {
  marks: { visible: boolean; geometry: unknown }[];
  markStyle: { solid: unknown; broken: unknown };
}

// CI uses software WebGL; keep each assertion/poll's own deadline, but allow
// the complete multi-step interaction (including reload/tutorial transitions).
test.describe.configure({ timeout: 150_000 });

test('tutorial differentiates the deceptive gaze by shape, then hides it without changing the body cues', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.click('.solo-line');
  await page.locator('.modes button').filter({ hasText: /チュートリアル|Tutorial/ }).click();
  await expect(page.locator('.tut small')).toHaveText('1 / 10');
  await page.click('.tut button[data-primary]');
  await expect(page.locator('.tut small')).toHaveText('2 / 10');
  await expect(page.locator('.tut p')).toContainText(/broken red arrow|途切れた赤い矢印/);
  const signs = () => page.evaluate(() => {
    const { view } = window.__pk as unknown as { view: MarkerView };
    return view.marks.filter(m => m.visible).map(m => m.geometry === view.markStyle.broken ? 'broken' : m.geometry === view.markStyle.solid ? 'solid' : 'unknown');
  });
  await expect.poll(signs, { timeout: 40_000 }).toContain('broken');
  await page.click('.tut button[data-primary]');
  await expect(page.locator('.tut small')).toHaveText('3 / 10');
  await expect(page.locator('.tut p')).toContainText(/solid green arrows|途切れない緑の矢印/);
  await expect.poll(signs, { timeout: 40_000 }).toContain('solid');
  expect(await signs()).not.toContain('broken');
  await page.click('.tut .ghost');
  await expect(page.locator('.title')).toBeVisible();
  await expect.poll(signs).toEqual([]);
  expect(errors).toEqual([]);
});
