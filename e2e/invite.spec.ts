import { expect, test, type Page } from '@playwright/test';

/* The way a friend comes into the game: a link, with the host in another app while it is sent. */
interface Pk { controller: { seek(m: object): Promise<void>; cancelSeek(): void; saveSettings(s: object): void; setAway(away: boolean): void; storage: { flushForRestart(s: object): Promise<boolean> } }; store: { getState(): { screen: string; lang: string; settings: object; duel: { phase: string; why: string | null; mode: string; match: { friendly: boolean; stake: number } | null } | null; hud: { daily?: boolean } } } }
const pk = <T>(p: Page, f: (g: Pk) => T) => p.evaluate(`(${f.toString()})(window.__pk)`) as Promise<T>;
const ready = async (p: Page, url = '/?quality=low') => { await p.goto(url); await expect(p.locator('.me .tier')).toBeVisible(); };
const link = async (p: Page) => {
  await p.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { (window as unknown as { __sent: ShareData }).__sent = d; } }));
  await p.locator('.send-invite').click(); const text = await p.evaluate(() => (window as unknown as { __sent: ShareData }).__sent.text ?? ''); return text.split('\n').at(-1)!;
};

test('a link sent while the host is away starts a free match as soon as both are there', async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  await ready(page); await pk(page, (g) => void g.controller.seek({ mode: 'friend' })); await expect(page.locator('.seek .code')).toHaveValue(/^\d{4}$/);
  const code = await page.locator('.seek .code').inputValue(), url = await link(page); expect(new URL(url).searchParams.get('friend')).toBe(code);
  await page.screenshot({ path: info.outputPath('invite.png') });
  await pk(page, (g) => g.controller.setAway(true));
  const other = await browser.newContext(), friend = await other.newPage(); await friend.goto(`${url}&quality=low`);
  // Somebody who has never played: no menu, no lesson, just the friend who will be back in a moment.
  await expect(friend.locator('.seek .radar')).toBeAttached(); expect(new URL(friend.url()).search).toBe('?quality=low');
  await expect(page.locator('.seek .code')).toHaveValue(code);
  await pk(page, (g) => g.controller.setAway(false));
  for (const p of [page, friend]) await expect.poll(() => pk(p, (g) => { const m = g.store.getState().duel?.match; return m && { friendly: m.friendly, stake: m.stake }; }), { timeout: 60_000 }).toEqual({ friendly: true, stake: 0 });
  await other.close();
});

test('a called off invitation is said at once, and a daily link opens the challenge for whoever knows the controls', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await ready(page); await pk(page, (g) => void g.controller.seek({ mode: 'friend' })); await expect(page.locator('.seek .code')).toHaveValue(/^\d{4}$/);
  const code = await page.locator('.seek .code').inputValue(); await pk(page, (g) => g.controller.cancelSeek());
  const other = await browser.newContext(), late = await other.newPage(); await late.goto(`/?quality=low&via=invite&friend=${code}`);
  await expect(late.locator('.warn[role=alert]')).toBeVisible(); await other.close();
  // First a newcomer, then somebody who has had the lesson.
  await page.goto('/?quality=low&via=daily&daily=1'); await expect(page.locator('.title')).toBeVisible();
  // Leave only when the lesson is on disk: a busy machine can take longer than any fixed wait.
  expect(await pk(page, (g) => { g.controller.saveSettings({ tutorialDone: true }); return g.controller.storage.flushForRestart(g.store.getState().settings); })).toBe(true);
  await page.goto('/?quality=low&via=daily&daily=1'); await page.waitForFunction(() => '__pk' in window); await expect.poll(() => pk(page, (g) => g.store.getState().screen)).toBe('play'); expect(await pk(page, (g) => g.store.getState().hud.daily)).toBe(true);
});

test('chats and search engines get whole addresses, in Japanese when asked', async ({ request, baseURL }) => {
  const at = async (path: string, lang = 'en') => (await request.get(path, { headers: { 'accept-language': lang } })).text(), meta = (html: string, p: string) => new RegExp(`(?:property|name)="${p}" content="([^"]*)"`).exec(html)?.[1];
  const en = await at('/'); expect(meta(en, 'og:image')).toBe(`${baseURL}/og.jpg`); expect(meta(en, 'og:url')).toBe(`${baseURL}/`); expect(en).toContain('lang="en"');
  const ja = await at('/?via=share&hl=ja'); expect(meta(ja, 'og:title')).toContain('ピケスタ'); expect(ja).toContain(`rel="canonical" href="${baseURL}/?hl=ja"`);
  expect(meta(await at('/', 'ja,en;q=0.8'), 'og:title')).toContain('ピケスタ');
  for (const path of ['/about', '/ja']) { const html = await at(path); expect(meta(html, 'og:image')).toBe(`${baseURL}/og.jpg`); expect(html).toContain(`rel="canonical" href="${baseURL}${path}"`); }
  const picture = await request.get('/og.jpg'); expect(picture.headers()['content-type']).toBe('image/jpeg'); expect((await picture.body()).length).toBeLessThan(600_000);
  expect(await at('/robots.txt')).toContain(`Sitemap: ${baseURL}/sitemap.xml`); expect(await at('/sitemap.xml')).toContain(`<loc>${baseURL}/ja</loc>`);
});
