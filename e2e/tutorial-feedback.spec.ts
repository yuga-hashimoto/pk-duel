import { expect, test } from '@playwright/test';
import type { KickSim, Input } from '../src/core/session';
import type { useGame } from '../src/app/store';
import type { useClub } from '../src/app/club';

interface Pk {
  controller: { sim: KickSim; tape(s: KickSim): void; onResult(): void; advance(): void; skip(): void; saveSettings(p: object): void };
  store: typeof useGame; club: typeof useClub;
}

test('first visit: watch the real cue again, retry the same shot, and play a CPU match while connecting', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(() => (window.__pk as unknown as Pk).controller.saveSettings({ language: 'ja' }));
  await page.locator('.title nav > .big').click();
  await expect(page.locator('.tut small')).toHaveText('1 / 2');
  // Step the real simulation and record its real poses at fixed ticks, independent of CI graphics speed.
  const finish = (target: { x: number; y: number } | null) => page.evaluate((dive) => {
    const { controller: c, store } = window.__pk as unknown as Pk, s = c.sim;
    for (let i = 0; i < 1600 && !s.result; i++) {
      const input: Input = { start: true, look: 0, feint: 0, shot: null, dive: null, pending: null };
      if (s.o.human === 'shooter' && s.armed && s.t > -.15 && !s.locked) input.shot = { technique: 'inside', aim: { x: 2.7, y: 1 }, power: .75, curl: 0 };
      if (s.o.human === 'keeper' && dive && s.phase === 'runup' && s.t > -.15) input.dive = dive;
      s.step(input); c.tape(s);
    }
    if (!s.result) throw Error('Simulation did not finish');
    c.onResult(); c.advance();
    return { seed: s.o.seed, target: s.result.target, technique: s.technique, runUp: s.runUp,
      done: store.getState().hud.tutorial?.done, records: store.getState().records.length };
  }, target);
  expect((await finish(null)).done).toBe(true);
  await page.locator('.tut [data-primary]').click();
  await expect(page.locator('.tut small')).toHaveText('2 / 2');
  const failed = await finish(null);
  expect(failed.done).toBe(false);
  expect(failed.records).toBe(0);
  await expect(page.locator('.tut-read')).toContainText(failed.target.x > .9 ? '左' : failed.target.x < -.9 ? '右' : '中央');
  await expect(page.locator('.tut [data-primary]')).toHaveText('同じ条件で再挑戦');
  await page.locator('.tut button').filter({ hasText: '見返す' }).click();
  await expect(page.locator('.replay')).toBeVisible();
  await page.evaluate(() => (window.__pk as unknown as Pk).controller.skip());
  await expect(page.locator('.tut small')).toHaveText('2 / 2');
  // Result feedback doesn't overflow its card and remains reachable.
  expect(await page.locator('.tut').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator('.tut [data-primary]').click();
  await expect(page.locator('.tut-read')).toHaveCount(0);
  const retry = await finish(failed.target);
  expect(retry).toEqual({ ...failed, done: true });
  await expect(page.locator('.tut-read')).toContainText('腰と軸足を読み切った');
  await page.evaluate(() => (window.__pk as unknown as Pk).club.getState().set({ net: 'connecting' }));
  await page.locator('.tut [data-primary]').click();
  await expect(page.locator('.score .cpu')).toBeVisible();
  expect(await page.evaluate(() => {
    const { store } = window.__pk as unknown as Pk, s = store.getState();
    return { done: s.settings.tutorialDone, records: s.records.length, duel: s.duel, mode: s.hud.mode };
  })).toEqual({ done: true, records: 0, duel: null, mode: 'shootout' });
});
