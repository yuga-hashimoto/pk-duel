import { expect, test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { Scenario } from '../src/app/scenarios';
import type { useGame } from '../src/app/store';
import type { KickSim } from '../src/core/session';

interface PracticePage {
  controller: Pick<GameController, 'startPractice' | 'saveSettings' | 'practiceNext' | 'practiceRetry' | 'practiceReview'> & { sim: KickSim; onResult(): void };
  store: typeof useGame;
}

test('practice tracks completed attempts, including retries, but never changes match records', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const role = isMobile ? 'keeper' : 'shooter';
  const scenario: Scenario = { human: role, view: role, shooter: 'aoi', keeper: 'mizuno', difficulty: 'amateur', patch: {}, scale: 0.75, marks: null, gaze: false, choose: true };
  await page.evaluate((s) => {
    const { controller: c } = window.__pk as unknown as PracticePage;
    c.saveSettings({ language: 'ja' }); c.startPractice(s);
  }, scenario);
  const progress = page.locator('.practice-progress');
  const finish = (success: boolean) => page.evaluate((success) => {
    const { controller: c } = window.__pk as unknown as PracticePage;
    const s = c.sim;
    // Use real simulation, make the verdict deterministic to exercise both branches.
    for (let i = 0; i < 1200 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
    s.result!.outcome = s.o.human === 'keeper' ? (success ? 'saved' : 'goal') : (success ? 'goal' : 'saved');
    c.onResult();
  }, success);
  await expect(progress).toContainText('0/0');
  await finish(true);
  await expect(progress).toContainText('1/1');
  await expect(progress).toContainText('最長連続 1');
  // Reviewing the same kick and retrying it does not add another completed attempt.
  expect(await page.evaluate(() => {
    const { controller: c, store } = window.__pk as unknown as PracticePage;
    c.practiceReview();
    const count = store.getState().hud.practice?.attempts;
    c.practiceRetry();
    return count;
  })).toBe(1);
  await expect(progress).toContainText('1/1');
  await finish(true);
  await expect(progress).toContainText('2/2');
  await expect(progress).toContainText('最長連続 2');
  await page.evaluate(() => (window.__pk as unknown as PracticePage).controller.practiceNext());
  await expect(progress).toContainText('2/2');
  await finish(false);
  await expect(progress).toContainText('2/3');
  await expect(progress).toContainText('最長連続 2');
  expect(await progress.evaluate((el) => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => window.__pk.store.getState().records.length)).toBe(0);
  await page.evaluate((s) => (window.__pk as unknown as PracticePage).controller.startPractice(s), scenario);
  await expect(progress).toContainText('0/0');
  await expect(progress).toContainText('最長連続 0');
});
