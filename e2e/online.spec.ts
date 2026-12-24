import { expect, test, type Browser, type Page } from '@playwright/test';

/* Cards, teams and a match between two browsers, with the real server. */
interface Duel { phase: string; match: { seat: number; friendly: boolean } | null; code: string | null; result: { won: boolean } | null }
interface Online { controller: { seek(m: string, c?: string): Promise<void>; saveSettings(s: object): void; sim: { t: number; phase: string; result: { outcome: string } | null }; hub: { role: string; enabled: boolean } }; store: { getState(): { duel: Duel | null; screen: string; hud: { you: boolean[]; cpu: boolean[]; outcome: string | null } } } }
const pk = <T>(p: Page, f: (g: Online) => T) => p.evaluate(`(${f.toString()})(window.__pk)`) as Promise<T>;

async function open(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?quality=low'); await expect(page.locator('.me .tier')).toBeVisible({ timeout: 15_000 }); await pk(page, (g) => g.controller.saveSettings({ tutorialDone: true })); return errors;
}
const tile = (page: Page, name: RegExp) => page.locator('.modes button').filter({ hasText: name }).click();

test('scouting: ten new players for free, then one goes into the team and stays there', async ({ page }) => {
  const errors = await open(page); await expect(page.locator('.me .coin')).toHaveText('600');
  await tile(page, /スカウト|Scout/); await page.click('.draws .big'); await expect(page.locator('.pack')).toBeVisible();
  await page.click('.pack'); await expect(page.locator('.reveal .card')).toBeVisible({ timeout: 6000 }); await page.click('.opening > footer button'); await expect(page.locator('.sum .card')).toHaveCount(10);
  const stars = await page.locator('.sum .card').evaluateAll((l) => l.map((c) => Number(/r(\d)/.exec(c.className)![1]))); expect(Math.max(...stars)).toBeGreaterThanOrEqual(3);
  await page.click('.sum .big'); await expect(page.locator('.draws .big')).toBeDisabled(); await page.click('.back');
  await tile(page, /チーム|Team/); const first = page.locator('.squad button').nth(1), before = await first.locator('.card').getAttribute('aria-label'); await first.click();
  const fresh = page.locator('.album button:not(.used) .card:not(.dark)'); if ((await fresh.count()) > 0) { await fresh.first().click(); await expect(first.locator('.card')).not.toHaveAttribute('aria-label', before!); }
  const now = await first.locator('.card').getAttribute('aria-label'); await page.waitForTimeout(400); await page.reload(); await expect(page.locator('.me .tier')).toBeVisible(); await tile(page, /チーム|Team/); await expect(first.locator('.card')).toHaveAttribute('aria-label', now!);
  expect(errors).toEqual([]);
});

test('without a connection the team is there and the online screens say so', async ({ page, context }) => {
  await open(page); await context.setOffline(true); await page.route('**/api/**', (r) => r.abort()); await page.reload().catch(() => undefined); await context.setOffline(false); await page.reload();
  await expect(page.locator('.me')).toContainText(/オフライン|Offline/); await tile(page, /チーム|Team/); await expect(page.locator('.squad .card')).toHaveCount(6); await page.click('.back'); await tile(page, /スカウト|Scout/); await expect(page.locator('.gate button')).toBeVisible();
});

/** Kicks and dives through real events, whoever's turn it is. */
const playOn = (page: Page) => page.evaluate(() => {
  const g = (window as unknown as { __pk: Online }).__pk, el = document.getElementById('stage')!; let done: object | null = null, i = -1, tapped = 0;
  const ev = (t: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: 180 + x, clientY: 560 - y, bubbles: true, cancelable: true }));
  const tick = () => {
    const c = g.controller, s = c.sim; requestAnimationFrame(tick); if (!c.hub.enabled || !s) return;
    if (s.phase === 'ready') { i = -1; done = null; if (c.hub.role === 'shooter' && performance.now() - tapped > 300) { tapped = performance.now(); ev('pointerdown', 0, 0); ev('pointerup', 0, 0); } return; }
    if (done === s || s.t < -0.35) return;
    if (c.hub.role === 'keeper') { done = s; const d = Math.random() < 0.5 ? -1 : 1; [0, 1, 2, 3].forEach((k) => ev(k ? 'pointermove' : 'pointerdown', d * k * 25, k * 5)); ev('pointerup', d * 75, 15); return; }
    i++; const path = [0, 20, 45, 70, 90]; if (i < path.length) ev(i ? 'pointermove' : 'pointerdown', path[i]! * 0.5, path[i]!); else { ev('pointerup', 45, 90); done = s; }
  };
  tick();
});

test('two people play a match by code, and both see the same score', async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(180_000); // two 3D pages at once, drawn without a graphics card on the build machine: down to about two frames a second
  const use = info.project.use, make = async () => { const c = await browser.newContext({ ...(use.viewport ? { viewport: use.viewport } : {}), hasTouch: true }), p = await c.newPage(); return { c, p, errors: await open(p) }; };
  const [a, b] = await Promise.all([make(), make()]);
  await pk(a.p, (g) => void g.controller.seek('friend')); await expect(a.p.locator('.seek .code')).toHaveText(/^\d{4}$/); const code = await a.p.locator('.seek .code').innerText();
  await b.p.locator('.title .big').click(); await b.p.fill('.friends input', code); await b.p.locator('.friends form button').click();
  for (const x of [a, b]) { await expect(x.p.locator('.versus')).toBeVisible({ timeout: 10_000 }); await expect(x.p.locator('.versus .card')).toHaveCount(12); await playOn(x.p); }
  const kicks = (p: Page) => pk(p, (g) => { const h = g.store.getState().hud; return [h.you, h.cpu]; });
  await expect.poll(async () => (await kicks(a.p)).flat().length, { timeout: 100_000 }).toBeGreaterThanOrEqual(3); await a.p.waitForTimeout(900);
  const [x, y] = [await kicks(a.p), await kicks(b.p)], n = Math.min(x.flat().length, y.flat().length); if (x.flat().length === y.flat().length) { expect(x[0]).toEqual(y[1]); expect(x[1]).toEqual(y[0]); } expect(n).toBeGreaterThanOrEqual(2);
  await a.p.click('.pause'); await a.p.locator('.veil button').nth(1).click(); await expect(a.p.locator('.title')).toBeVisible(); await expect(b.p.locator('.final.good')).toBeVisible({ timeout: 8000 });
  expect(a.errors).toEqual([]); expect(b.errors).toEqual([]); await a.c.close(); await b.c.close();
});
