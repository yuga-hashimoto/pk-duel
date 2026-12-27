import { expect, test } from '@playwright/test';
import type { KickRecord } from '../src/core/types';
import type { useGame } from '../src/app/store';

test('the form chart compares equal CPU samples and changes difficulty on desktop and small phones', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(() => {
    const { store } = window.__pk as unknown as { store: typeof useGame };
    const record = (success: boolean, extra: Partial<KickRecord> = {}): KickRecord => ({
      at: Date.now(), mode: 'shooter', role: 'shooter', difficulty: 'pro', success, outcome: success ? 'goal' : 'saved',
      target: { x: 1, y: 1 }, crossing: null, speed: 25, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3,
      reactionMs: null, timingErrorMs: null, decisions: [], opponentId: 'aoi', ...extra,
    });
    const series = (n:number, wins:number, extra: Partial<KickRecord> = {}) => Array.from({length:n},(_,i)=>record(i < wins,extra));
    store.getState().set({ lang:'ja', screen:'stats', settings:{...store.getState().settings,difficulty:'pro'}, records:[
      ...series(10,3),...series(10,8),...series(5,5,{difficulty:'amateur'}),...series(20,20,{mode:'duel'}),
      ...series(20,0,{mode:'keeper',role:'keeper',outcome:'goal'}),...series(20,0,{mode:'keeper',role:'keeper',outcome:'miss'}),
    ] });
  });
  const chart = page.locator('.recent-form');
  await expect(chart.locator('.form-delta')).toHaveText('30% → 80%');
  await expect(chart.locator('.form-col small')).toHaveText(['3/10','8/10']);
  expect(await chart.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await chart.getByRole('button',{name:'アマチュア'}).click();
  await expect(chart.locator('.form-delta')).toHaveCount(0);
  await expect(chart).toContainText('5/20');
  await expect(chart.locator('.form-col small')).toHaveText(['–','5/5']);
  await page.locator('.tabs').getByRole('button',{name:'ゴールキーパー'}).click();
  await expect(chart.locator('.form-delta')).toHaveText('0% → 0%');
  await expect(chart.locator('.form-col small')).toHaveText(['0/10','0/10']);
  await expect(chart).toContainText('GKはセーブと失点のみ集計');
});
