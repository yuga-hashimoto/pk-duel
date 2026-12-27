import { expect, test, type Page } from '@playwright/test';

interface View {
  frame(...args: unknown[]): void;
  drawCalls?: number;
}

const draws = (page: Page) => page.evaluate(() => (window.__pk as unknown as { view: View }).view.drawCalls!);
const frames = (page: Page, count: number) => page.evaluate(async count => {
  for (let i = 0; i < count; i++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}, count);

// Check the stadium itself, not the opaque pause overlay or the HUD.
async function sceneWeight(page: Page): Promise<number> {
  const style = await page.addStyleTag({ content: '#root, #hud { visibility: hidden !important }' });
  try { return (await page.locator('#gl').screenshot({ type: 'jpeg', quality: 40 })).length; }
  finally { await style.evaluate(e => { e.parentNode?.removeChild(e); }); }
}

test('a CPU pause stops 3D submissions, redraws on resize, then resumes on both desktop and phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'beginner', opponent: 'mizuno' }));
  await page.waitForFunction(() => window.__pk.controller.hub.enabled);
  await page.evaluate(() => {
    const { view } = window.__pk as unknown as { view: View }, frame = view.frame.bind(view);
    view.drawCalls = 0;
    view.frame = (...args) => { view.drawCalls!++; frame(...args); };
  });
  await expect.poll(() => draws(page)).toBeGreaterThan(0);
  const liveWeight = await sceneWeight(page);
  await page.click('.pause');
  await expect(page.locator('.veil')).toBeVisible();
  await frames(page, 5); // ResizeObserver may still have a pending notification.
  const paused = await draws(page), phase = await page.evaluate(() => window.__pk.controller.sim.phase);
  const size = () => page.locator('#gl').evaluate(e => [(e as HTMLCanvasElement).width, (e as HTMLCanvasElement).height]);
  const before = await size();
  await frames(page, 12);
  expect(await draws(page)).toBe(paused);
  expect(await sceneWeight(page)).toBeGreaterThan(liveWeight * .6);
  expect(await page.evaluate(() => window.__pk.controller.sim.phase)).toBe(phase);

  const old = page.viewportSize()!;
  await page.setViewportSize({ width: Math.max(320, old.width - 40), height: old.height - 40 });
  await expect.poll(() => draws(page)).toBeGreaterThan(paused);
  await expect.poll(size).not.toEqual(before);
  await frames(page, 5);
  const resized = await draws(page);
  await frames(page, 12);
  expect(await draws(page)).toBe(resized);
  expect(await page.evaluate(() => window.__pk.controller.sim.phase)).toBe(phase);

  await page.locator('.veil [data-primary]').click();
  await expect(page.locator('.veil')).toHaveCount(0);
  await expect.poll(() => draws(page)).toBeGreaterThan(resized);
  expect(errors).toEqual([]);
});
