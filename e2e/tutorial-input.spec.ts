import { expect, test } from '@playwright/test';

interface TutorialController {
  startTutorial(course: 'first' | 'full', step?: number): void;
  hub: { enabled: boolean; device: string };
  sim: { phase: string };
}

test('first-visit instructions follow mouse, touch, keyboard and controller without starting a kick just to show help', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.click('.title .big');
  await expect(page.locator('.tut small')).toHaveText('1 / 2');
  const body = page.locator('.tut p');
  if (isMobile) {
    await expect(body).toContainText(/Swipe|スワイプ/);
    await expect(page.locator('.tut-other')).toHaveCount(0);
  } else {
    await expect(body).toContainText(/Drag|ドラッグ/);
    await expect(page.locator('.tut-other')).toContainText(/Keyboard: Space|キーボード：Space/);
  }
  await page.waitForFunction(() => window.__pk.controller.hub.enabled);
  await page.keyboard.press('ArrowRight');
  await expect(body).toContainText(/press and release Space again|Spaceをもう一度押して離す/);
  await expect(page.locator('.tut-other')).toHaveCount(0);
  expect(await page.evaluate(() => window.__pk.controller.sim.phase)).toBe('ready');

  // The real game's gamepad polling sees a virtual stick; no A edge is sent.
  await page.evaluate(() => {
    const pad = { connected: true, axes: [0.75, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  });
  await expect(body).toContainText(/press and release A again|Aをもう一度押して離す/);
  expect(await page.evaluate(() => window.__pk.controller.sim.phase)).toBe('ready');
  await page.evaluate(() => (window.__pk.controller as unknown as TutorialController).startTutorial('first', 1));
  await expect(page.locator('.tut small')).toHaveText('2 / 2');
  await expect(body).toContainText(/plant foot|軸足/);
  await expect(body).toContainText(/Stick or D-pad \+ A|スティック／十字キー＋A/);

  await page.waitForFunction(() => window.__pk.controller.hub.enabled);
  await page.evaluate(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true }));
  // An actively used controller disappearing is now an intentional safety pause.
  // Wait for it rather than racing the keyboard event against the disconnect poll.
  await expect(page.getByRole('status').filter({hasText:/Controller disconnected|コントローラーの接続が切れました/})).toBeVisible();
  const time=()=>page.evaluate(()=>(window.__pk.controller.sim as unknown as {t:number}).t);
  const frozen=await time();await page.waitForTimeout(100);expect(await time()).toBe(frozen);
  await page.getByRole('button',{name:/^Resume$|^再開$/}).click();
  await page.keyboard.press('ArrowRight');
  await expect(body).toContainText(/Q W E A S D/);
  const panel = await page.locator('.tut').boundingBox();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await expect(page.locator('.tut .ghost')).toBeVisible();
  await page.click('.tut .ghost');
  await expect(page.locator('.title')).toBeVisible();
  expect(errors).toEqual([]);
});
