import { expect, test, type Page } from '@playwright/test';
import type { Duel, useGame } from '../src/app/store';
import type { useClub } from '../src/app/club';
import type { PlayerInfo } from '../src/core/duel/protocol';

interface Pk { store: typeof useGame; club: typeof useClub }

const core = [
  '.res-title', '.res-board', '.res-side:first-child .avatar', '.res-side:last-child .avatar',
  '.res-side:first-child > b', '.res-side:last-child > b', '.tally', '.res-nums', '.tierbar',
  '.res-row:last-child', '.duel-result-messages', '.duel-result-details summary', '.res-foot > .big',
  '.res-alt button:first-child', '.res-alt button:last-child',
];

// Check geometry before interacting: Playwright click scrolls a target into
// view automatically, which would hide the original regression.
async function fits(page: Page, prize: boolean) {
  const selectors = [...core, ...(prize ? ['.prize', '.promo'] : ['.res-rest'])];
  await expect.poll(() => page.evaluate((selectors) => {
    const result = document.querySelector<HTMLElement>('.duel-result')!;
    const scroll = result.querySelector<HTMLElement>('.res-scroll')!;
    const frame = result.getBoundingClientRect(), clip = scroll.getBoundingClientRect();
    const outside = selectors.filter(selector => {
      const el = result.querySelector(selector);
      if (!el) return true;
      const rect = el.getBoundingClientRect(), area = scroll.contains(el) ? clip : frame;
      return !rect.width || !rect.height || rect.top < Math.max(0, area.top) - 1
        || rect.bottom > Math.min(innerHeight, area.bottom) + 1
        || rect.left < Math.max(0, area.left) - 1 || rect.right > Math.min(innerWidth, area.right) + 1;
    });
    return { outside, overflowX: Math.max(0, scroll.scrollWidth - scroll.clientWidth - 1),
      overflowY: Math.max(0, scroll.scrollHeight - scroll.clientHeight - 1), scrolled: scroll.scrollTop };
  }, selectors)).toEqual({ outside: [], overflowX: 0, overflowY: 0, scrolled: 0 });
}

test('online result fits the score, rewards, communication and next match without scrolling', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(() => {
    const { store, club } = window.__pk as unknown as Pk;
    const p = { ...club.getState().profile, coins: 20000, rookie: 0, rating: 1252 };
    club.getState().set({ profile: p });
    const first: PlayerInfo = { id: 'p1', name: 'ペナルティキッカーズ', rating: 1252, squad: p.squad, levels: p.owned };
    const rival: PlayerInfo = { ...first, id: 'p2', name: 'International FC United' };
    const duel: Duel = { phase: 'over', mode: 'ranked', code: null, why: null, away: false, broken: false,
      match: { k: 'match', seat: 0, players: [first, rival], cpu: null, friendly: false, stake: 1000, now: Date.now() },
      again: { wants: [false, true], open: true },
      result: { won: true, reason: 'score', reward: { coins: 1400, rating: 1252, delta: 8,
        streak: 3, bonus: 400, card: { id: 'sato', level: 2, coins: 0, isNew: false }, rookie: null, piggy: 5 } },
    };
    store.getState().set({ screen:'result',lang:'ja',duel,emotes:[{i:2,preset:'challenge',at:1},{i:4,preset:'rematch',at:2}] });
    store.getState().patchHud({ you: [true, true, true, false, true, true], cpu: [true, false, true, true, true, false] });
    // Simulate safe areas even in a headless browser.
    document.documentElement.style.setProperty('--safe-area-inset-top', '12px');
    document.documentElement.style.setProperty('--safe-area-inset-bottom', '12px');
  });
  await expect(page.locator('.duel-result .res-title')).toHaveText('WIN');
  await expect(page.locator('.duel-result [data-message-side=me]')).toContainText('負けないぞ');
  await expect(page.locator('.duel-result [data-message-side=them]')).toContainText('再戦しよう');
  await expect(page.locator('.duel-result .res-foot .big')).toContainText('相手が再戦を待っています');
  await fits(page, true);
  const chat=page.locator('.duel-result-messages .quick-trigger');
  await chat.click();
  const presets=page.locator('.duel-result-messages .quick-presets button');
  await expect(presets).toHaveText(['対戦ありがとう！','再戦しよう！']);
  await expect(page.locator('.duel-result-messages .quick-emojis button')).toHaveCount(6);
  const pop=(await page.locator('.quick-popover').boundingBox())!;
  expect(pop.y).toBeGreaterThanOrEqual(0);expect(pop.x).toBeGreaterThanOrEqual(0);
  expect(pop.x+pop.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(pop.y+pop.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await chat.click();

  // Optional share/report actions can be reached without making core
  // rewards or the primary actions move outside the viewport.
  const scoreBefore = await page.locator('.duel-result .res-title').boundingBox();
  const actionBefore = await page.locator('.duel-result .res-foot > .big').boundingBox();
  await page.locator('.duel-result-details summary').click();
  await expect(page.locator('.duel-result-detail-panel')).toBeVisible();
  await page.getByRole('button', { name: '結果を共有' }).click();
  await expect(page.locator('.duel-result-detail-panel .res-preview textarea')).toBeVisible();
  const panel = (await page.locator('.duel-result-detail-panel').boundingBox())!;
  expect(panel.y).toBeGreaterThanOrEqual(0);
  expect(panel.y + panel.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(await page.locator('.duel-result .res-title').boundingBox()).toEqual(scoreBefore);
  expect(await page.locator('.duel-result .res-foot > .big').boundingBox()).toEqual(actionBefore);
  await page.locator('.duel-result-details summary').click();

  // At a normal tall phone size, keep even the ordinary streak progress
  // visible when there is no prize card, and check an English layout too.
  if (isMobile) await page.setViewportSize({ width: 393, height: 852 });
  await page.evaluate(() => {
    const { store } = window.__pk as unknown as Pk, d = store.getState().duel!;
    store.getState().set({ lang: 'en', duel: { ...d, result: { ...d.result!, won: false,
      reward: { ...d.result!.reward!, coins: -1000, delta: -8, streak: 0, bonus: 0, card: null } } } });
  });
  await expect(page.locator('.duel-result .res-title')).toHaveText('LOSE');
  await fits(page, false);

  // With the menu already open, an explicit departure closes it immediately
  // for both a human and an AI. Previously the AI still offered reactions.
  for(const cpu of [null,1] as const){
    await page.evaluate(cpu=>{
      const {store}=window.__pk as unknown as Pk,d=store.getState().duel!;
      store.getState().set({duel:{...d,match:{...d.match!,cpu},again:{open:true,wants:[false,false]}}});
    },cpu);
    // Close any reopened menu first, then explicitly open it.
    if(await chat.getAttribute('aria-expanded')==='true')await chat.click();
    await expect(chat).toBeEnabled();await chat.click();
    await expect(page.locator('.quick-popover')).toBeVisible();
    await page.evaluate(()=>{
      const {store}=window.__pk as unknown as Pk,d=store.getState().duel!;
      store.getState().set({duel:{...d,again:{open:false,wants:[false,false],why:'left'}}});
    });
    await expect(chat).toBeDisabled();await expect(chat).toHaveAttribute('aria-expanded','false');
    await expect(page.locator('.quick-popover')).toHaveCount(0);
    await expect(page.locator('.duel-result [data-message-side=me]')).toContainText('I won’t lose!');
  }
  // A timed-out human table can still exchange farewells while both
  // connections remain. Rematch invitations must disappear immediately.
  await page.evaluate(()=>{
    const {store}=window.__pk as unknown as Pk,d=store.getState().duel!;
    store.getState().set({duel:{...d,match:{...d.match!,cpu:null},again:{open:false,wants:[false,false]}},emotes:[{i:4,preset:'goodGame',at:3},null]});
  });
  await expect(page.locator('.duel-result [data-message-side=me]')).toContainText('Good game!');
  if(await chat.getAttribute('aria-expanded')!=='true')await chat.click();
  await expect(presets).toHaveText(['Good game!']);
  await expect(page.locator('.duel-result-messages .quick-emojis button')).toHaveCount(6);
  await chat.click();
});
