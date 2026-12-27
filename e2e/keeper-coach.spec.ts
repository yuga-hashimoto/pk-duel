import { expect, test } from '@playwright/test';
import type { KickRecord } from '../src/core/types';

test('the keeper report launches a focused drill without counting training shots', async ({ page }) => {
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  const kicks: KickRecord[] = Array.from({ length: 5 }, (_, i) => ({
    at: i, mode: 'shootout', role: 'keeper', difficulty: 'amateur', opponentId: 'aoi',
    outcome: 'goal', success: false, target: { x: 2, y: 1 }, crossing: { x: 2, y: 1 },
    speed: 18, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3,
    reactionMs: null, timingErrorMs: null, decisions: [], technique: 'instep',
  }));
  await page.evaluate((records) => {
    window.__pk.controller.saveSettings({ difficulty: 'amateur', tutorialDone: true });
    window.__pk.store.getState().set({ records, screen: 'stats' });
  }, kicks);
  await page.locator('.tabs button').nth(1).click();
  const drill = page.locator('.coach-drill');
  await expect(drill).toContainText(/強打|Power/);
  await expect(drill).toContainText('0/5');
  await drill.click();
  await expect(page.locator('.hud .score')).toContainText(/練習|Practice/);
  // The real simulation must use the actual selected kick, not just a UI label.
  await page.waitForFunction(() => window.__pk.controller.sim.result !== null, null, { timeout: 45_000 });
  const result = await page.evaluate(() => ({
    technique: (window.__pk.controller.sim.result as unknown as { technique: string }).technique,
    records: window.__pk.store.getState().records.length,
  }));
  expect(result).toEqual({ technique: 'instep', records: 5 });
});
