import { expect, test, type Page } from '@playwright/test';

interface CameraView {
  frame(shot: { roll?: number }, ball: unknown, dt: number, options: { hand: number }): void;
  shake(n: number): void;
  shakeAmt: number;
  lastMotion?: { hand: number; roll: number; shake: number };
}
interface Pk {
  view: CameraView;
  controller: { saveSettings(s: object): void };
  store: { getState(): { settings: { shake: 'auto' | boolean } } };
}
const preference = (page: Page) => page.evaluate(() => (window.__pk as unknown as Pk).store.getState().settings.shake);
const motion = (page: Page) => page.evaluate(() => (window.__pk as unknown as Pk).view.lastMotion);
async function watchMotion(page: Page) {
  await page.evaluate(() => {
    const { view } = window.__pk as unknown as Pk, frame = view.frame.bind(view);
    view.frame = (shot, ball, dt, options) => {
      view.lastMotion = { hand: options.hand, roll: shot.roll ?? 0, shake: view.shakeAmt };
      frame(shot, ball, dt, options);
    };
  });
}

test('auto camera shake follows live reduced-motion preference and clears leftover shake', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  expect(await preference(page)).toBe('auto');
  await watchMotion(page);
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Simulate a previous impact just as the OS preference changes. It must not linger.
  await page.evaluate(() => (window.__pk as unknown as Pk).view.shake(.03));
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  expect(await preference(page)).toBe('auto');
  expect(errors).toEqual([]);
});

test('manual camera shake choices persist and auto can be restored from the settings screen', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?offline&quality=low&seed=11');
  await page.waitForSelector('.title');
  await page.evaluate(() => (window.__pk as unknown as Pk).controller.saveSettings({ language: 'en', tutorialDone: true }));
  await page.locator('.title header .back').click();
  const choice = page.getByRole('group', { name: 'Camera shake', exact: true });
  const button = (label: string) => choice.getByRole('button', { name: label, exact: true });
  await expect(button('Auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.panel')).toContainText('Auto follows your device');
  // Observe the preference-induced redraw rather than requiring an animated background.
  await watchMotion(page);
  await button('On').click();
  expect(await preference(page)).toBe(true);
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  await page.reload();
  await page.waitForSelector('.title');
  expect(await preference(page)).toBe(true);

  await page.locator('.title header .back').click();
  await expect(button('On')).toHaveAttribute('aria-pressed', 'true');
  await watchMotion(page);
  await button('Off').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  await button('Auto').click();
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  expect(await preference(page)).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  expect(errors).toEqual([]);
});
