import { expect, test, type Page } from '@playwright/test';

/* Real browser, real events. Input is fired inside the page so that automation latency does not decide the kick. */
interface Sim { t: number; phase: string; result: { outcome: string; target: { x: number } } | null; shooter: { cues: { hipYaw: number } } }
interface Pk { controller: { sim: Sim; hub: { enabled: boolean }; startMatch(c: object): void }; store: { getState(): { records: unknown[] } } }
declare global { interface Window { __pk: Pk } }

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?seed=7&quality=low'); await page.waitForSelector('.title'); return errors;
}
const live = (page: Page) => page.waitForFunction(() => window.__pk.controller.hub.enabled);
const after = (page: Page, t: number) => page.waitForFunction((v) => window.__pk.controller.sim.phase !== 'ready' && window.__pk.controller.sim.t > v, t, { polling: 'raf' });

test('first visit offers the tutorial, which runs and can be skipped', async ({ page }) => {
  const errors = await open(page);
  await page.click('.title .big'); await expect(page.locator('.tut')).toBeVisible();
  await page.click('.tut button[data-primary]'); await expect(page.locator('.tut small')).toHaveText('2 / 10');
  await page.click('.tut .ghost'); await expect(page.locator('.title')).toBeVisible(); expect(errors).toEqual([]);
});

test('shooter: start and flick (or keys); the kick is recorded and survives a reload', async ({ page, isMobile }) => {
  const errors = await open(page);
  await page.locator('.modes button').filter({ hasText: /ひとりで|Play alone/ }).click(); await page.locator('.modes button').filter({ hasText: /シューター|Shooter/ }).click(); await page.click('.panel footer .big'); await live(page);
  if (isMobile) {
    await page.evaluate(() => {
      const el = document.getElementById('stage')!, sim = window.__pk.controller.sim, path = [0, 14, 34, 58, 80, 96];
      const ev = (t: string, d: number) => el.dispatchEvent(new PointerEvent(t, { pointerId: 3, pointerType: 'touch', clientX: 200 + d, clientY: 600 - d, bubbles: true, cancelable: true }));
      ev('pointerdown', 0); ev('pointerup', 0); let i = 0;
      const tick = () => { // one step of the flick per frame, once the ball is near
        if (sim.phase === 'runup' && sim.t > -0.5) { ev(i ? 'pointermove' : 'pointerdown', path[i]!); i++; }
        if (i < path.length) requestAnimationFrame(tick); else ev('pointerup', path[path.length - 1]!);
      };
      tick();
    });
  } else {
    await page.keyboard.press('Space'); await page.keyboard.down('ArrowRight'); await after(page, -0.7); await page.keyboard.press('Space', { delay: 120 }); await page.keyboard.up('ArrowRight');
  }
  await expect(page.locator('.banner')).toBeVisible({ timeout: 10_000 }); await expect(page.locator('.chips')).toContainText('km/h');
  const count = () => page.evaluate(() => window.__pk.store.getState().records.length);
  await expect.poll(count).toBe(1); expect(await page.evaluate(() => window.__pk.controller.sim.result!.target.x)).toBeGreaterThan(1.5);
  await page.reload(); await page.waitForSelector('.title'); expect(await count()).toBe(1); expect(errors).toEqual([]);
});

test('keeper: a dive on the visible cue is accepted and judged', async ({ page, isMobile }) => {
  const errors = await open(page);
  await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'keeper', difficulty: 'beginner', opponent: 'aoi' })); await live(page); await after(page, 0);
  if (isMobile) await page.evaluate(() => {
    const el = document.getElementById('stage')!, d = -Math.sign(window.__pk.controller.sim.shooter.cues.hipYaw);
    ['pointerdown', 'pointermove', 'pointermove', 'pointermove'].forEach((t, i) => el.dispatchEvent(new PointerEvent(t, { pointerId: 4, pointerType: 'touch', clientX: 200 + d * i * 25, clientY: 500, bubbles: true, cancelable: true })));
  }); else await page.keyboard.press((await page.evaluate(() => window.__pk.controller.sim.shooter.cues.hipYaw)) > 0 ? 'KeyA' : 'KeyD');
  await expect(page.locator('.banner')).toBeVisible({ timeout: 10_000 }); expect(errors).toEqual([]);
});

test('works offline after the first visit', async ({ page, context }) => {
  await open(page); await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.reload(); await page.waitForSelector('.title');
  await context.setOffline(true); await page.reload(); await expect(page.locator('.title')).toBeVisible({ timeout: 20_000 }); await context.setOffline(false);
});
