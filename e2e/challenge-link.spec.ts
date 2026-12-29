import { expect, test, type Page } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface Pk { controller: { sim: KickSim; onResult(): void; advance(): void; startSuddenDeath(): void; quit(): void }; store: typeof useGame }
const NOW = new Date('2026-12-29T03:00:00Z'), TODAY = Math.floor((NOW.getTime() + 9 * 3_600_000) / 86_400_000);

/** Finishes the five kicks with `wins` successes; only the verdicts are chosen. */
const play = (page: Page, wins: number) => page.evaluate((wins) => {
  const { controller: c, store } = window.__pk as unknown as Pk;
  for (let n = 0; n < 8 && store.getState().screen === 'play'; n++) {
    const s = c.sim;
    for (let i = 0; i < 1600 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
    s.result!.outcome = s.o.human === 'keeper' ? (n < wins ? 'saved' : 'goal') : (n < wins ? 'goal' : 'saved');
    c.onResult(); c.advance();
  }
  const g = store.getState(); return { screen: g.screen, day: g.result?.daily?.day };
}, wins);

test('a challenge link leads a new player through the same five kicks and on to the next link', async ({ page, isMobile, request }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(NOW);
  await page.goto(`/?via=dare&daily=${TODAY}-3&hl=ja&quality=low&seed=7`);
  const card = page.locator('.dare-card');
  await expect(card).toContainText(/挑戦状が届いた|You have been challenged/); await expect(card).toContainText('3/5');
  expect(new URL(page.url()).search).toBe('?quality=low&seed=7');
  await expect(page.locator('.title [data-primary]')).toHaveCount(1);
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
  // The keyboard and the gamepad share menu navigation: the card is where it starts.
  await page.keyboard.press('ArrowDown'); await expect(card.locator('.big')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.score .dots i')).toHaveCount(5);
  expect(await play(page, 4)).toEqual({ screen: 'result', day: TODAY });
  const verdict = page.locator('.res-dare');
  await expect(verdict).toHaveAttribute('data-dare', 'dareWin'); await expect(verdict).toContainText('3/5');
  await page.getByRole('button', { name: /結果を共有|Share score/ }).first().click();
  const lines = (await page.locator('.res-preview textarea').inputValue()).split('\n');
  expect(lines.at(-1)).toMatch(new RegExp(`^http://localhost:\\d+/\\?via=dare&daily=${TODAY}-4(&hl=ja)?$`));
  expect(lines.at(-2)).toMatch(/超えられる\?|Can you beat it\?/);
  // Playing again keeps the same score to beat; any other match forgets it.
  await page.locator('.res-preview > button').click();
  await page.locator('.res-foot .big').click(); await play(page, 2);
  await expect(verdict).toHaveAttribute('data-dare', 'dareLose'); await expect(verdict).toContainText('3/5');
  await page.evaluate(() => { const c = (window.__pk as unknown as Pk).controller; c.quit(); c.startSuddenDeath(); });
  expect(await page.evaluate(() => (window.__pk as unknown as Pk).store.getState().result)).toBeNull();
  await page.evaluate(() => (window.__pk as unknown as Pk).controller.quit());
  await expect(card).toHaveCount(0);
  // The chat preview says the score, and nothing else from the query.
  const html = await (await request.get(`/?daily=${TODAY}-3&hl=ja&evil=%22%3E`)).text();
  expect(html).toContain('<title>挑戦状:相手は3/5 | ピケスタ</title>');
  expect(html).toContain(`/?daily=${TODAY}-3&hl=ja"`); expect(html).not.toContain('evil');
  const english = await (await request.get(`/?daily=${TODAY}-2`, { headers: { 'accept-language': 'en' } })).text();
  expect(english).toContain('<title>Challenge: they got 2/5 | PK Stars</title>');
});

test('an old challenge offers today’s five without comparing, and it can be closed', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(NOW);
  await page.goto(`/?offline&quality=low&daily=${TODAY - 7}-5`);
  const card = page.locator('.dare-card');
  await expect(card).toContainText(/期限切れ|has ended/); await expect(card).not.toContainText('5/5');
  await card.locator('.big').click();
  expect((await play(page, 3)).day).toBe(TODAY);
  await expect(page.locator('.res-dare')).toHaveCount(0);
  await page.goto(`/?offline&quality=low&daily=${TODAY - 6}-2`);
  await card.locator('.big').click();
  expect((await play(page, 2)).day).toBe(TODAY - 6);
  await expect(page.locator('.res-dare')).toHaveAttribute('data-dare', 'dareDraw');
  await page.goto(`/?offline&quality=low&daily=${TODAY}-1`);
  await card.locator('.dare-close').click(); await expect(card).toHaveCount(0);
  await expect(page.locator('.title [data-primary]')).toHaveCount(1);
});
