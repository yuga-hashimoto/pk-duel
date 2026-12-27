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

test('two real no-release misses offer a distinct release-timing drill and return to the original practice',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:640}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const scenario:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'amateur',patch:{},scale:.75,marks:'keeper',gaze:false,choose:true};
  await page.evaluate(s=>{
    const c=(window.__pk as unknown as {controller:GameController}).controller;
    c.saveSettings({language:'en',tutorialDone:true});c.startPractice(s);
  },scenario);
  const finish=()=>page.evaluate(()=>{
    const c=(window.__pk as unknown as {controller:{sim:KickSim;onResult():void;afterResult(skipped:boolean):void}}).controller;
    const s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('No practice result');
    const reason=s.explain('shooter')[0];c.onResult();c.afterResult(false);
    return reason;
  });
  expect(await finish()).toBe('noRelease');
  await page.evaluate(()=>(window.__pk as unknown as {controller:GameController}).controller.practiceNext());
  expect(await finish()).toBe('noRelease');
  await page.locator('.practice-finish').click();
  const summary=page.locator('.practice-summary');
  await expect(summary.locator('.practice-summary-score b')).toHaveText('0/2');
  const share=summary.locator('.practice-share-toggle');await share.click();
  await expect(summary.locator('.res-preview textarea')).toHaveValue(/Practice summary[\s\S]*Speed 75%[\s\S]*Goals 0\/2/);
  const image=summary.locator('.score-image img');await expect(image).toBeVisible();
  await expect.poll(()=>image.evaluate((el:HTMLImageElement)=>[el.naturalWidth,el.naturalHeight])).toEqual([1080,1080]);
  expect(await summary.locator('.res-preview').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const save=summary.locator('.score-image button').first();expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const download=page.waitForEvent('download');await save.click();
  expect((await download).suggestedFilename()).toBe('pk-practice.png');
  await share.click();
  const recommend=summary.locator('.practice-remedial-drill');
  await expect(recommend).toContainText('Release timing');
  await recommend.click();
  await expect(page.locator('.practice-progress')).toContainText('Within timing band 0/0');
  await finish();
  await page.locator('.practice-review-return').click();
  await expect(summary.locator('.practice-summary-score b')).toHaveText('0/2');
  expect(await page.evaluate(()=>{const s=(window.__pk as unknown as PracticePage).store.getState();return {records:s.records.length,practice:s.settings.practiceRecords.length};})).toEqual({records:0,practice:0});
});
