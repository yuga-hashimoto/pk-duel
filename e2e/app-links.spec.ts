import { spawn, type ChildProcess } from 'node:child_process';
import { devices, expect, test, type Page } from '@playwright/test';

/* Links for people without the app, on a server of its own that says the app is released. The shared one has both values empty. */
const PORT = (Number(process.env.E2E_PORT) || 4173) + 100, CERT = '80:79:F4:50:F0:8A:19:69:61:1D:4C:82:B7:63:B4:04:AA:E1:E2:A7:69:05:1E:04:1F:2B:F3:ED:D7:85:4C:09';
const { userAgent: IPHONE } = devices['iPhone 13']!, { userAgent: ANDROID } = devices['Pixel 7']!, { userAgent: DESKTOP } = devices['Desktop Chrome']!;
let server: ChildProcess, base = '';

test.beforeAll(async () => {
  const info = test.info();
  const port = PORT + info.parallelIndex; base = `http://localhost:${port}`;
  server = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(port), '--inspector-port', '0', '--persist-to', `test-results/stores-${info.parallelIndex}`,
    ...['MODERATION:off', 'APP_STORE_ID:123456789', 'PLAY_STORE:1', 'APPLE_TEAM_ID:TEAM123456'].flatMap((v) => ['--var', v])], { detached: true, stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  await expect.poll(() => fetch(`${base}/robots.txt`).then((r) => r.status, () => 0), { timeout: 60_000 }).toBe(200);
});
// npx starts more processes of its own: the whole group goes.
test.afterAll(() => { if (server?.pid) process.kill(-server.pid); });

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const tall = async (page: Page) => { for (const a of await page.locator('main a').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44); };

for (const [name, userAgent, store] of [['iPhone', IPHONE, 'https://apps.apple.com/app/id123456789?ct=invite&mt=8'], ['Android', ANDROID, 'https://play.google.com/store/apps/details?id=app.pkduel.game&referrer=utm_source%3Dlink%26utm_campaign%3Dinvite']] as const) {
  test(`${name}: a link shows the way to the store, and the browser is still there`, async ({ browser }, info) => {
    const context = await browser.newContext({ userAgent, viewport: { width: 320, height: 640 }, locale: 'ja-JP', isMobile: true, hasTouch: true }), page = await context.newPage(), asked: string[] = [];
    page.on('request', (r) => asked.push(new URL(r.url()).pathname));
    const res = (await page.goto(`${base}/?via=invite&friend=1234&hl=ja&evil=%3Cscript%3E`))!;
    expect(res.headers()['cache-control']).toBe('no-store'); expect(res.headers()['vary']).toContain('user-agent');
    await expect(page.locator('main h1')).toHaveText('友だちから招待が届いています');
    await expect(page.locator('a.get')).toHaveAttribute('href', store);
    await expect(page).toHaveTitle(/ピケスタ/); await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${base}/og.jpg`);
    expect(await res.text()).not.toMatch(/evil|<script/);
    expect(await fits(page)).toBe(true); await tall(page);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
    await page.setViewportSize({ width: 640, height: 320 }); expect(await fits(page)).toBe(true); await page.screenshot({ path: info.outputPath(`${name}-wide.png`) });
    expect(asked.filter((p) => p !== '/' && p !== '/og.jpg' && !p.startsWith('/icons/'))).toEqual([]);
    await expect(page.locator('a.web')).toHaveAttribute('href', '/?via=invite&friend=1234&hl=ja&web=1');
    await page.locator('a.web').click(); await page.waitForFunction(() => '__pk' in window);
    expect(new URL(page.url()).search).toBe('');
    await context.close();
  });
}

test('a visitor whose browser already keeps the game still gets the guide, and the saved game offline', async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ userAgent: ANDROID, viewport: { width: 390, height: 780 } }), page = await context.newPage();
  await page.goto(`${base}/?quality=low`); await page.waitForSelector('.title');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.reload(); await page.waitForSelector('.title');
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const res = (await page.goto(`${base}/?via=share`))!;
  expect(res.fromServiceWorker()).toBe(true); await expect(page.locator('a.get')).toBeVisible(); await expect(page.locator('#gl')).toHaveCount(0);
  await context.setOffline(true);
  await page.goto(`${base}/?via=share&quality=low`); await page.waitForSelector('.title');
  await context.close();
});

test('computers and robots get the game’s page with Safari’s banner, and phones read the proof files', async ({ request }) => {
  const at = async (path: string, ua: string) => (await request.get(base + path, { headers: { 'user-agent': ua } })).text();
  for (const ua of [DESKTOP, 'Twitterbot/1.0', `${IPHONE} (compatible; Googlebot/2.1)`]) { const html = await at('/?via=share', ua); expect(html).toContain('id="gl"'); expect(html).not.toContain('class="get"'); }
  for (const path of ['/', '/about', '/ja']) expect(await at(path, DESKTOP)).toContain('<meta name="apple-itunes-app" content="app-id=123456789">');
  const apple = await request.get(`${base}/.well-known/apple-app-site-association`);
  expect(apple.headers()['content-type']).toContain('application/json'); expect((await apple.json()).applinks.details[0].appIDs).toEqual(['TEAM123456.app.pkduel.game']);
  expect((await (await request.get(`${base}/.well-known/assetlinks.json`)).json())[0].target.sha256_cert_fingerprints).toEqual([CERT]);
});

test('with the values empty, a phone plays in the browser as before', async ({ request }) => {
  const html = await (await request.get('/?via=invite&friend=1234', { headers: { 'user-agent': IPHONE } })).text();
  expect(html).toContain('id="gl"'); expect(html).not.toContain('apple-itunes-app');
  expect((await request.get('/.well-known/apple-app-site-association')).status()).toBe(404);
});
