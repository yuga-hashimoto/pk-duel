import { expect, test, type Page } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { Outcome } from '../src/core/types';

interface ScorePage {
  controller: { sim: KickSim; onResult(): void; advance(): void; quit(): void };
}

async function kick(page: Page, outcome: Outcome) {
  // Simulate the real kick, then set a stable verdict to test the score meanings.
  await page.evaluate(outcome => {
    const { controller: c } = window.__pk as unknown as ScorePage, s = c.sim;
    for (let i = 0; i < 1200 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
    if (!s.result) throw Error('Kick did not finish');
    s.result.outcome = outcome;
    c.onResult(); c.advance();
  }, outcome);
}

test('goalkeeper and daily scores use the correct units and accessible per-kick results', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date('2026-12-28T00:00:00Z')); // odd JST day: daily goalkeeper
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(() => {
    window.__pk.controller.saveSettings({ language: 'en', tutorialDone: true, soloLength: 3 });
    window.__pk.controller.startMatch({ mode: 'keeper', difficulty: 'beginner', opponent: 'aoi' });
  });
  const unit = page.locator('.score .score-unit'), dots = page.locator('.score .side.you .dots i');
  await expect(unit).toHaveText('Saves');
  await expect(dots).toHaveCount(3);
  await expect(dots.nth(0)).toHaveAttribute('aria-label', 'Kick 1: Not taken');
  await kick(page, 'miss');
  await expect(dots.nth(0)).toHaveAttribute('aria-label', 'Kick 1: Not saved');
  await expect(dots.nth(0)).toHaveAttribute('data-k', 'out');
  await kick(page, 'saved');
  await expect(dots.nth(1)).toHaveAttribute('aria-label', 'Kick 2: Saved');
  await kick(page, 'goal');
  await expect(page.locator('.res-score-unit')).toHaveText('Saves');
  await expect(page.locator('.res-solo .res-kicks li').nth(0)).toHaveAttribute('aria-label', 'Kick 1: Not saved');
  await expect(page.locator('.res-solo .res-kicks li').nth(1)).toHaveAttribute('aria-label', 'Kick 2: Saved');

  await page.evaluate(() => (window.__pk as unknown as ScorePage).controller.quit());
  await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await page.locator('.daily-entry').click();
  await expect(unit).toHaveText('No-goal kicks');
  await expect(dots).toHaveCount(5);
  expect(await page.locator('.score .side.you').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await kick(page, 'miss'); // daily credits prevention, not a goalkeeper save
  await expect(dots.nth(0)).toHaveAttribute('aria-label', 'Kick 1: No goal');
  await expect(dots.nth(0)).toHaveAttribute('data-k', 'in');
  await kick(page, 'goal');
  await expect(dots.nth(1)).toHaveAttribute('aria-label', 'Kick 2: Goal');
  await expect(dots.nth(1)).toHaveAttribute('data-k', 'out');
  await kick(page, 'saved'); await kick(page, 'post'); await kick(page, 'goal');
  await expect(page.locator('.res-score-unit')).toHaveText('No-goal kicks');
  await expect(page.locator('.res-solo .res-kicks li')).toHaveCount(5);
  await expect(page.locator('.res-solo .res-kicks li').nth(0)).toHaveAttribute('aria-label', 'Kick 1: No goal');
  await expect(page.locator('.res-solo .res-kicks li').nth(1)).toHaveAttribute('aria-label', 'Kick 2: Goal');
  expect(await page.evaluate(() => window.__pk.store.getState().records.length)).toBe(3);
  expect(errors).toEqual([]);
});
