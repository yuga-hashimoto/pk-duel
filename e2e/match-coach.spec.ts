import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { GameController } from '../src/app/controller';
import type { useGame } from '../src/app/store';

interface MatchPage {
  controller: Pick<GameController, 'startMatch' | 'saveSettings'> & { sim: KickSim; onResult(): void; advance(): void };
  store: typeof useGame;
}

test('the match report recommends retrying a real kick setup for a repeated mistake', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const match = await page.evaluate(() => {
    const { controller: c, store } = window.__pk as unknown as MatchPage;
    c.saveSettings({ language: 'ja', tutorialDone: true });
    c.startMatch({ mode: 'shooter', difficulty: 'amateur', opponent: 'mizuno' });
    const seeds: number[] = [];
    while (store.getState().screen === 'play' && seeds.length < 10) {
      const s = c.sim;
      seeds.push(s.o.seed);
      for (let i = 0; i < 1200 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
      // No release is the mistake; force a non-goal verdict for deterministic coverage.
      s.result!.outcome = 'miss';
      c.onResult(); c.advance();
    }
    return { last: seeds.at(-1), count: store.getState().records.length };
  });
  const coach = page.locator('.res-coach');
  await expect(coach).toContainText('10本目');
  await expect(coach).toContainText('10×');
  await expect(coach).toContainText('スワイプが間に合わなかった');
  expect(await page.locator('.res-scroll').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await coach.getByRole('button').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  expect(await page.evaluate(() => {
    const { controller: c, store } = window.__pk as unknown as MatchPage;
    return { last: c.sim.o.seed, count: store.getState().records.length };
  })).toEqual(match);
});
