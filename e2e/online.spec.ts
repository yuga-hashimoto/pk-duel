import { expect, test, type Browser, type Page } from '@playwright/test';

/* Cards, teams and a match between two browsers, with the real server. */
interface Duel { phase: string; match: { seat: number; friendly: boolean; players: readonly { id: string }[] } | null; code: string | null; result: { won: boolean } | null; again?: { wants: readonly [boolean, boolean]; open: boolean; why?:'left'|'coins' } | null }
interface Online { controller: { seek(m: { mode: string; code?: string; venue?: string }): Promise<void>; saveSettings(s: object): void; sim: { t: number; phase: string; result: { outcome: string } | null }; hub: { role: string; enabled: boolean } }; store: { getState(): { duel: Duel | null; screen: string; hud: { you: boolean[]; cpu: boolean[]; outcome: string | null } } } }
const pk = <T>(p: Page, f: (g: Online) => T) => p.evaluate(`(${f.toString()})(window.__pk)`) as Promise<T>;

async function open(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?quality=low'); await expect(page.locator('.me .tier')).toBeVisible(); await pk(page, (g) => g.controller.saveSettings({ tutorialDone: true })); return errors;
}
/** One of the five places at the bottom of the screen. */
const go = (page: Page, name: RegExp) => page.locator('.dock button').filter({ hasText: name }).click();

test('scouting: ten new players for free, then one goes into the team and stays there', async ({ page }) => {
  const errors = await open(page); await expect(page.locator('.me .coin')).toHaveText('600');
  await go(page, /ショップ|Shop/); await page.click('.draws .big'); await expect(page.locator('.pack')).toBeVisible();
  await page.click('.pack'); await expect(page.locator('.reveal .card')).toBeVisible(); await page.locator('.opening').getByRole('button',{name:/^(まとめて見る|Show all)$/}).click(); await expect(page.locator('.sum .card')).toHaveCount(10);
  const stars = await page.locator('.sum .card').evaluateAll((l) => l.map((c) => Number(/r(\d)/.exec(c.className)![1]))); expect(Math.max(...stars)).toBeGreaterThanOrEqual(3);
  await page.click('.sum .big'); await expect(page.locator('.draws .big')).toBeDisabled();
  await go(page, /カード|Cards/); const first = page.locator('.squad button').nth(1), before = await first.locator('.card').getAttribute('aria-label'); await first.click();
  const fresh = page.locator('.album button:not(.used) .card:not(.dark)');
  if ((await fresh.count()) > 0) {
    const expected = await fresh.first().getAttribute('aria-label');
    await fresh.first().click();
    await expect(page.locator('.lineup-compare')).toBeVisible();
    await page.getByRole('button', { name: /チームに入れる|Add to the team/ }).click();
    await expect(first.locator('.card')).not.toHaveAttribute('aria-label', before!);
    await expect(first.locator('.card')).toHaveAttribute('aria-label', expected!);
  }
  const now = await first.locator('.card').getAttribute('aria-label'); await page.waitForTimeout(400); await page.reload(); await expect(page.locator('.me .tier')).toBeVisible(); await go(page, /カード|Cards/); await expect(first.locator('.card')).toHaveAttribute('aria-label', now!);
  expect(errors).toEqual([]);
});

test('without a connection the team is there and the online screens say so', async ({ page, context }) => {
  await open(page); await context.setOffline(true); await page.route('**/api/**', (r) => r.abort()); await page.reload().catch(() => undefined); await context.setOffline(false); await page.reload();
  await expect(page.locator('.me')).toContainText(/オフライン|Offline/); await go(page, /カード|Cards/); await expect(page.locator('.squad .card')).toHaveCount(6); await go(page, /ショップ|Shop/); await expect(page.locator('.gate button')).toBeVisible();
});

test('the profile takes a name and a photo', async ({ page }) => {
  const errors = await open(page); await page.click('.me'); await expect(page.locator('.myface')).toBeVisible();
  await page.locator('.profile input[maxlength]').fill('テスト太郎'); await page.locator('.profile form').first().locator('button').click(); await expect(page.locator('.profile form').first().locator('button')).toBeDisabled();
  // Any picture will do: one of the game's own icons.
  await page.locator('.myface input[type=file]').setInputFiles('public/icons/icon-192.png'); await expect(page.locator('.myface .avatar.photo')).toBeVisible();
  await page.reload(); await expect(page.locator('.me > b')).toHaveText('テスト太郎'); await expect(page.locator('.me .avatar.photo')).toBeVisible();
  expect(errors).toEqual([]);
});

test('an account can be deleted from the profile, and the next one starts afresh', async ({ page }) => {
  const errors = await open(page); const free = page.locator('.fillers button').first(); await free.click(); await expect(page.locator('.me .coin')).toHaveText('700');
  await page.click('.me'); await page.locator('.profile .back').filter({ hasText: /アカウントを削除|Delete account/ }).click(); await page.locator('.profile .line').filter({ hasText: /削除する|Delete for good/ }).click();
  await page.click('.back'); await expect(page.locator('.me .coin')).toHaveText('600'); expect(errors).toEqual([]);
});

/** Kicks and dives through real events, whoever's turn it is. `shoots` false: starts the run-up but never swipes and never dives, so that the match is lost quickly. */
const playOn = (page: Page, shoots = true) => page.evaluate((shoots) => {
  const g = (window as unknown as { __pk: Online }).__pk, el = document.getElementById('stage')!; let done: object | null = null, i = -1, tapped = 0;
  const ev = (t: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: 180 + x, clientY: 560 - y, bubbles: true, cancelable: true }));
  const tick = () => {
    const c = g.controller, s = c.sim; requestAnimationFrame(tick); if (!c.hub.enabled || !s) return;
    if (s.phase === 'ready') { i = -1; done = null; if (c.hub.role === 'shooter' && performance.now() - tapped > 300) { tapped = performance.now(); ev('pointerdown', 0, 0); ev('pointerup', 0, 0); } return; }
    if (!shoots || done === s || s.t < -0.35) return;
    if (c.hub.role === 'keeper') { done = s; const d = Math.random() < 0.5 ? -1 : 1; [0, 1, 2, 3].forEach((k) => ev(k ? 'pointermove' : 'pointerdown', d * k * 25, k * 5)); ev('pointerup', d * 75, 15); return; }
    i++; const path = [0, 20, 45, 70, 90]; if (i < path.length) ev(i ? 'pointermove' : 'pointerdown', path[i]! * 0.5, path[i]!); else { ev('pointerup', 45, 90); done = s; }
  };
  tick();
}, shoots);

test('two people play a match by code, and both see the same score', async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(180_000); // two 3D pages at once, drawn without a graphics card on the build machine: down to about two frames a second
  const use = info.project.use, make = async () => { const c = await browser.newContext({ ...(use.viewport ? { viewport: use.viewport } : {}), hasTouch: true }), p = await c.newPage(); return { c, p, errors: await open(p) }; };
  const [a, b] = await Promise.all([make(), make()]);
  // A name and a photo for the host, a name for the guest: each has to show up on the other phone.
  await a.p.click('.me'); await a.p.locator('.myface input[type=file]').setInputFiles('public/icons/icon-192.png'); await expect(a.p.locator('.myface .avatar.photo')).toBeVisible();
  for (const [p, name] of [[a.p, 'ホスト'], [b.p, 'ゲスト']] as const) await p.evaluate((name) => (window as unknown as { __pk: { controller: { club: { rename(n: string): Promise<void> } } } }).__pk.controller.club.rename(name), name);
  await pk(a.p, (g) => void g.controller.seek({ mode: 'friend' })); await expect(a.p.locator('.seek .code')).toHaveValue(/^\d{4}$/); const code = await a.p.locator('.seek .code').inputValue();
  await go(b.p, /フレンド|Friends/); await b.p.fill('.friends input', code);
  // Start the first side's UI action while the other joins, rather than waiting
  // for both software-rendered animations to finish in the 7s introduction.
  await Promise.all([
    b.p.locator('.friends form button').click(),
    a.p.locator('.versus .quick-presets button').first().click({force:true}),
  ]);
  await Promise.all([
    expect(a.p.locator('.versus .card')).toHaveCount(12),
    expect(b.p.locator('.versus .card')).toHaveCount(12),
    expect(a.p.locator('.versus [data-message-side="me"]')).toContainText(/よろしく！|Good luck!/),
    expect(b.p.locator('.versus [data-message-side="them"]')).toContainText(/よろしく！|Good luck!/),
  ]);
  await Promise.all([a, b].map(x=>playOn(x.p)));
  await expect(b.p.locator('.score .side.cpu b')).toHaveText('ホスト', { timeout: 40_000 }); await expect(b.p.locator('.score .side.cpu .avatar.photo')).toHaveCount(1); await expect(a.p.locator('.score .side.cpu b')).toHaveText('ゲスト', { timeout: 40_000 });
  const kicks = (p: Page) => pk(p, (g) => { const h = g.store.getState().hud; return [h.you, h.cpu]; });
  await expect.poll(async () => (await kicks(a.p)).flat().length, { timeout: 100_000 }).toBeGreaterThanOrEqual(1);
  await a.p.locator('.stamps button[aria-expanded]').click(); await a.p.locator('.stamps button').nth(2).click(); // a reaction reaches both
  await expect(a.p.locator('.emote.me')).toHaveText('🔥'); await expect(b.p.locator('.emote.them')).toHaveText('🔥');
  await expect.poll(async () => (await kicks(a.p)).flat().length, { timeout: 100_000 }).toBeGreaterThanOrEqual(3); await a.p.waitForTimeout(900);
  const [x, y] = [await kicks(a.p), await kicks(b.p)], n = Math.min(x.flat().length, y.flat().length); if (x.flat().length === y.flat().length) { expect(x[0]).toEqual(y[1]); expect(x[1]).toEqual(y[0]); } expect(n).toBeGreaterThanOrEqual(2);
  await a.p.click('.pause'); await a.p.locator('.veil button').nth(1).click(); await expect(a.p.locator('.title')).toBeVisible(); await expect(b.p.locator('.final.good')).toBeVisible(); await expect(b.p.locator('.faceoff')).toContainText('ホスト');
  await expect(b.p.locator('.final .big')).not.toContainText(/もう一度|Play again/); // whoever left cannot be asked for another match
  expect(a.errors).toEqual([]); expect(b.errors).toEqual([]); await a.c.close(); await b.c.close();
});

test('one tap from home to a match; a rookie risks nothing, and what fills up by itself is there', async ({ page }) => {
  const errors = await open(page); await expect(page.locator('.rookie')).toContainText('10'); await expect(page.locator('.venues')).toHaveCount(0);
  const free = page.locator('.fillers button').first(); await free.click(); await expect(page.locator('.me .coin')).toHaveText('700'); await expect(free).toBeDisabled(); await expect(page.locator('.fillers button').nth(1)).toBeDisabled();
  await page.click('.season'); await expect(page.locator('.road li')).toHaveCount(20); await expect(page.locator('.goals li')).toHaveCount(3); await page.click('.back');
  await page.click('.stage .big'); await expect(page.locator('.versus .card')).toHaveCount(12, { timeout: 20_000 }); await expect(page.locator('.versus-center > strong .coin')).toHaveText('100');
  // Walking out costs a match of the ten, but no coins.
  await expect(page.locator('.score')).toBeVisible({ timeout: 20_000 }); await page.click('.pause'); await page.locator('.veil button').nth(1).click(); await expect(page.locator('.rookie')).toContainText('9'); await expect(page.locator('.me .coin')).toHaveText('700'); expect(errors).toEqual([]);
});

test('after the first matches there are four stakes to choose from', async ({ page, isMobile }) => {
  await page.route('**/api/me', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...(await res.json()), rookie: 0 } }); });
  const errors = await open(page); if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(400); await page.reload();
  await expect(page.locator('.stage > .big')).toBeVisible();
  await expect(page.locator('.rookie')).toHaveCount(0); await expect(page.locator('.venues')).toHaveCount(0);
  await expect(page.locator('.home-activities .solo-line')).toBeVisible(); await expect(page.locator('.home-rewards .season')).toBeVisible();
  expect(await page.locator('.title').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const before = await page.locator('.me .coin').innerText();
  await page.locator('.stage > .big').click();
  const v = page.locator('.venue-picker .venues button');
  await expect(v).toHaveCount(4); await expect(v.nth(2)).toBeDisabled(); await expect(v.nth(3)).toBeDisabled();
  await v.nth(1).click(); await expect(v.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await pk(page, g => g.store.getState().screen)).toBe('title');
  await expect(page.locator('.venue-picker header .coin')).toHaveText(before);
  await page.locator('.venue-picker .back').click();
  await expect(page.locator('.venues')).toHaveCount(0); await expect(page.locator('.me .coin')).toHaveText(before);
  await page.locator('.stage > .big').click(); await expect(v.nth(0)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('.venue-picker').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator('.venue-picker .back').click(); expect(errors).toEqual([]);
});

test('coins make a card stronger, and buy one of the three of the day', async ({ page }) => {
  const errors = await open(page); await go(page, /カード|Cards/); const strength = () => page.locator('.lvl strong').innerText(); await page.locator('.squad button').nth(1).click(); await page.click('.panel .line'); const before = Number(await strength());
  await page.click('.training .big'); await expect(page.locator('.lvl')).toContainText('Lv.2'); expect(Number(await strength())).toBe(before + 2); await expect(page.locator('.detail .purse')).toHaveText('550'); await page.click('.detail > .back');
  await go(page, /ショップ|Shop/); const shelf = page.locator('.shelf button'); await expect(shelf).toHaveCount(3); await shelf.nth(1).click(); await expect(page.locator('.training .big')).toBeDisabled(); await page.click('.detail > .back');
  await shelf.first().click(); await page.click('.training .big'); await page.click('.pack'); await expect(page.locator('.reveal .card')).toBeVisible(); await page.click('.opening'); await page.click('.sum .big'); await expect(shelf.first()).toHaveAttribute('data-sold', 'true'); await expect(page.locator('.panel > header .coin')).toHaveText('50'); expect(errors).toEqual([]);
});

test('when a match is over, one tap brings another one against the same team', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a whole match takes a minute, and nothing here depends on the size of the screen'); test.setTimeout(240_000);
  const errors = await open(page); await page.click('.stage .big'); await expect(page.locator('.versus .card')).toHaveCount(12, { timeout: 20_000 }); await playOn(page, false);
  const seen = () => pk(page, (g) => { const { duel: d, screen } = g.store.getState(); return { screen, phase: d?.phase, rival: d?.match?.players[d.match.seat ? 0 : 1]?.id, over: !!d?.result }; });
  const { rival } = await seen(); expect(rival).toBeTruthy(); await expect(page.locator('.final')).toBeVisible({ timeout: 150_000 }); await expect(page.locator('.final .gains')).toBeVisible();
  // Wait for the CPU’s delayed in-game decision, not merely the open invitation window.
  await expect.poll(() => pk(page, (g) => { const d = g.store.getState().duel; return d?.again && d.match ? (!d.again.open ? 'left' : d.again.wants[d.match.seat ? 0 : 1] ? 'asked' : null) : null; }), { timeout: 10_000 }).not.toBeNull();
  const again = await pk(page, (g) => g.store.getState().duel!.again!);
  if(again.why!=='left'){
    const chat=page.locator('.duel-result-messages .quick-trigger');await chat.click();
    const quick=page.locator('.duel-result-messages .quick-presets button');
    await expect(quick).toHaveCount(again.open?2:1);
    await expect(quick.first()).toHaveText(/対戦ありがとう！|Good game!/);
    await quick.first().click();
    await expect(page.locator('.duel-result-messages [data-message-side=me]')).toContainText(/対戦ありがとう！|Good game!/);
    expect((await pk(page,(g)=>g.store.getState().duel!.again!)).wants).toEqual(again.wants);
  }
  if (again.open) {
    await expect(page.locator('.final .big')).toContainText(/もう一度|Play again/); await page.click('.final .big'); await expect(page.locator('.versus')).toBeVisible(); expect(await seen()).toEqual({ screen: 'play', phase: 'versus', rival, over: false });
  } else {
    if(again.why==='left'){await expect(page.locator('.duel-result-messages .quick-trigger')).toBeDisabled();await expect(page.locator('.quick-popover')).toHaveCount(0);}
    await expect(page.locator('.final .big')).toContainText(/別の相手|New opponent/); await page.click('.final .big'); await expect(page.locator('.versus')).toBeVisible(); expect(await seen()).toMatchObject({ screen: 'play', phase: 'versus', over: false });
  }
  await expect(page.locator('.score')).toBeVisible(); await expect.poll(() => pk(page, (g) => { const h = g.store.getState().hud; return h.you.length + h.cpu.length; }), { timeout: 40_000 }).toBeGreaterThanOrEqual(1); expect(errors).toEqual([]);
});

test('the web sells nothing and shows no videos', async ({ page }) => {
  const errors = await open(page);
  await go(page, /ショップ|Shop/); await expect(page.locator('.draws')).toBeVisible(); await expect(page.locator('.videos, .gemshop, .pay')).toHaveCount(0);
  await go(page, /ホーム|Home/); await page.click('.season'); await expect(page.locator('.road li')).toHaveCount(20); await expect(page.locator('.road .paid, .passoffer')).toHaveCount(0); expect(errors).toEqual([]);
});

/** Stands in for the stores and AdMob, which only the apps have. */
const asApp = (page: Page) => page.evaluate(() => {
  const g = window as unknown as { __pk: { money: { setState(v: object): void } }; __bought: string[] }; g.__bought = [];
  g.__pk.money.setState({ money: { shop: true, ads: true, prices: async () => ({}), buy: async (id: string) => { g.__bought.push(id); return 'cancelled'; }, watch: async () => false, privacyNeeded: async () => false, privacy: async () => undefined } });
});

test('in the app: two videos, gem packs behind the age question, and the pass on the road', async ({ page }) => {
  const errors = await open(page); await asApp(page);
  await go(page, /ショップ|Shop/); await expect(page.locator('.videos button')).toHaveCount(2); await page.locator('.videos button').first().click(); await expect(page.locator('.videos .note')).toBeVisible();
  await expect(page.locator('.gemshop > div:not(.age) button')).toHaveCount(4); await page.locator('.gemshop > div:not(.age) button').first().click(); await expect(page.locator('.age')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __bought: string[] }).__bought)).toEqual([]);
  await page.locator('.age .line').nth(2).click(); await expect(page.locator('.age')).toHaveCount(0); await expect.poll(() => page.evaluate(() => (window as unknown as { __bought: string[] }).__bought)).toEqual(['pkduel.gems120']);
  await go(page, /ホーム|Home/); await page.click('.season'); await expect(page.locator('.road .paid')).toHaveCount(20); await expect(page.locator('.passoffer .big')).toContainText('800'); expect(errors).toEqual([]);
});
