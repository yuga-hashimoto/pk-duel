// Pictures for the stores and for chat previews, taken from the game itself: node scripts/store-shots.mjs
// Needs the game with its server (npm run build && npm run server), the dev server (npm run dev), Chrome, and a Japanese font on this machine.
// Writes docs/store/shots/<play|ios|ipad>-<ja|en>-<n>.jpg, docs/store/feature.jpg and public/og.jpg.
import { chromium } from '@playwright/test';

const game = process.env.GAME ?? 'http://localhost:8787', scene = process.env.SCENE ?? 'http://localhost:5173', root = new URL('../', import.meta.url), at = (p) => new URL(p, root).pathname;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const jpeg = (page, path, quality = 84) => page.screenshot({ path, type: 'jpeg', quality });
const data = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;

async function pitch(query, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${scene}/dev/scene.html?${query}`); await page.waitForFunction(() => window.__ready, null, { timeout: 90_000 });
  const b = await page.screenshot({ type: 'jpeg', quality: 92 }); await page.close(); return data(b);
}
/** Real screens with a team that somebody has after some weeks. Only this page is told so, the server is not. */
async function screens(lang, team) {
  const context = await browser.newContext({ viewport: { width: 412, height: 780 }, deviceScaleFactor: 2.5, locale: lang === 'ja' ? 'ja-JP' : 'en-US', hasTouch: true, isMobile: true }), page = await context.newPage();
  await page.goto(`${game}/?quality=low`); await page.locator('.me .tier').waitFor({ timeout: 60_000 });
  const out = {}, shot = async () => { await page.waitForTimeout(1200); return data(await page.screenshot({ type: 'jpeg', quality: 92 })); };
  await page.evaluate(() => window.__pk.controller.saveSettings({ tutorialDone: true })); await page.evaluate(() => void window.__pk.controller.seek({ mode: 'friend' })); await page.locator('.seek .code').waitFor({ timeout: 60_000 }); out.friend = await shot();
  await page.evaluate((team) => { const { controller, club, store } = window.__pk, p = club.getState().profile; controller.cancelSeek(); club.getState().set({ news: null, profile: { ...p, ...team, coins: 4250, rating: 1486, rookie: 0, streak: 2, piggy: 11, road: { points: 460, taken: 7 } } }); store.getState().set({ screen: 'team' }); }, team);
  await page.locator('.squad .card').first().waitFor(); out.team = await shot();
  await page.evaluate(() => window.__pk.store.getState().set({ screen: 'title' })); await page.locator('.title').waitFor(); out.home = await shot(); await context.close(); return out;
}
/** A few of the rarest players, straight from the game's own list. */
async function someTeam() {
  const page = await browser.newPage(); await page.goto(`${scene}/privacy.html`);
  const team = await page.evaluate(async () => {
    const { CARDS } = await import('/src/core/cards/index.ts'), best = (kind, n) => CARDS.filter((c) => c.kind === kind).sort((a, b) => b.rarity - a.rarity).slice(0, n).map((c) => c.id), takers = best('taker', 14), keepers = best('keeper', 4);
    return { squad: { keeper: keepers[0], takers: [2, 0, 1, 3, 4].map((i) => takers[i]) }, owned: Object.fromEntries([...takers, ...keepers].map((id, i) => [id, 1 + (i * 3) % 7])) };
  });
  await page.close(); return team;
}

const TEXT = {
  ja: { shoot: ['体を読め。', '逆を突け。'], save: ['止めるのも、', 'あなた。'], friend: ['リンク1つで、', '友だちと即対戦。'], team: ['260人から選ぶ、', '自分だけの6人。'], home: ['毎日変わる挑戦と、', '月間ランキング。'] },
  en: { shoot: ['Read the body.', 'Beat the keeper.'], save: ['Then you', 'go in goal.'], friend: ['One link.', 'Play a friend.'], team: ['260 players.', 'Pick your six.'], home: ['A new challenge', 'every day.'] },
};
const FONT = `'Noto Sans CJK JP','Hiragino Sans',system-ui,sans-serif`;
async function poster([a, b], picture, full, width, height, path) {
  const page = await browser.newPage({ viewport: { width, height } }), u = width / 100, wide = height > width * 2 ? 92 : height < width * 1.5 ? 56 : 78;
  await page.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden;background:#070b14;color:#fff;font-family:${FONT};position:relative}
    h1{position:absolute;z-index:2;left:${6 * u}px;right:${4 * u}px;top:${7 * u}px;font-size:${(/[ぁ-ん一-龠]/.test(a + b) ? 9.6 : 10.8) * u}px;line-height:1.22;font-weight:900;letter-spacing:-.01em;white-space:nowrap}h1 b{color:#c8ff2e}
    .full{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.shade{position:absolute;inset:0;background:linear-gradient(#070b14f2 0,#070b14a8 ${26 * u}px,transparent ${52 * u}px)}
    .phone{position:absolute;left:${(100 - wide) / 2 * u}px;width:${wide * u}px;top:${38 * u}px;border-radius:${4 * u}px ${4 * u}px 0 0;border:${0.7 * u}px solid #33445f;border-bottom:0;overflow:hidden;bottom:0}.phone img{width:100%;display:block}
    .glow{position:absolute;inset:0;background:radial-gradient(circle at 78% 12%,#1f4b35 0,transparent 46%),linear-gradient(160deg,#10203a,#070b14 62%)}</style>
    ${full ? `<img class="full" src="${picture}"><div class="shade"></div>` : `<div class="glow"></div><div class="phone"><img src="${picture}"></div>`}<h1>${a}<br><b>${b}</b></h1>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await jpeg(page, path); await page.close();
}
async function banner(width, height, path, picture) {
  const page = await browser.newPage({ viewport: { width, height } }), u = width / 100;
  await page.setContent(`<style>*{margin:0}body{width:${width}px;height:${height}px;overflow:hidden;color:#fff;font-family:${FONT};position:relative}img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    div{position:absolute;inset:0;background:linear-gradient(90deg,#070b14ee 0,#070b14b0 38%,transparent 66%)}section{position:absolute;left:${5 * u}px;top:50%;transform:translateY(-50%)}h1{font-size:${8.6 * u}px;line-height:1.05;font-weight:900;font-style:italic}p{font-size:${3 * u}px;line-height:1.45;font-weight:800;margin-top:${1.4 * u}px}b{color:#c8ff2e}</style>
    <img src="${picture}"><div></div><section><h1>PK STARS</h1><p>ピケスタ<br><b>Read the body. Win the shootout.</b></p></section>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await jpeg(page, path); await page.close();
}

const SIZES = { play: [1080, 1920], ios: [1320, 2868], ipad: [2064, 2752] };
const team = await someTeam(), [ja, en] = await Promise.all([screens('ja', team), screens('en', team)]);
// Two at a time: without a graphics card more of them starve each other.
const [wide, shootPlay] = await Promise.all([pitch('cam=net&t=0.45&sky=dusk', 1200, 630), pitch('cam=shooter&t=-0.1&sky=night', 1080, 1920)]);
const [shootIos, savePlay] = await Promise.all([pitch('cam=shooter&t=-0.1&sky=night', 1320, 2868), pitch('cam=keeper&t=-0.12&sky=dusk', 1080, 1920)]);
const saveIos = await pitch('cam=keeper&t=-0.12&sky=dusk', 1320, 2868);
const [shootIpad, saveIpad] = await Promise.all([pitch('cam=shooter&t=-0.1&sky=night', 1032, 1376), pitch('cam=keeper&t=-0.12&sky=dusk', 1032, 1376)]);
const PITCH = { play: [shootPlay, savePlay], ios: [shootIos, saveIos], ipad: [shootIpad, saveIpad] };
await banner(1200, 630, at('public/og.jpg'), wide); await banner(1024, 500, at('docs/store/feature.jpg'), wide);
await Promise.all(Object.entries(SIZES).flatMap(([store, [w, h]]) => Object.entries({ ja, en }).map(async ([lang, ui]) => {
  const t = TEXT[lang], shots = [[t.shoot, PITCH[store][0], true], [t.save, PITCH[store][1], true], [t.friend, ui.friend, false], [t.team, ui.team, false], [t.home, ui.home, false]];
  for (const [i, [words, picture, full]] of shots.entries()) await poster(words, picture, full, w, h, at(`docs/store/shots/${store}-${lang}-${i + 1}.jpg`));
})));
await browser.close();
