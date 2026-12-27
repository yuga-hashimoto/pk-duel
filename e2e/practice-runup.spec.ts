import { expect, test } from '@playwright/test';

test('a goalkeeper can choose a specific approach to practise on a narrow phone or desktop', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({ hasText: /反復練習|Drill/ }).click();
  const runUp = page.getByRole('group', { name: /^(助走|Run-up)$/ });
  await expect(runUp.getByRole('button', { name: /おまかせ|Any/ })).toHaveAttribute('aria-pressed', 'true');
  await runUp.getByRole('button', { name: /跳ねる|Hop/ }).click();
  await expect(runUp.getByRole('button', { name: /跳ねる|Hop/ })).toHaveAttribute('aria-pressed', 'true');
  const kick = page.getByRole('group', { name: /^(蹴り方|Kicks)$/ });
  await kick.getByRole('button', { name: /強打|Power/ }).click();
  expect(await runUp.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.locator('.panel footer .big').click();
  await expect.poll(() => page.evaluate(() => {
    const sim = window.__pk.controller.sim as unknown as { runUp: string; technique: string; shooter: { plan: { hop: boolean } } };
    return [sim.runUp, sim.technique, sim.shooter.plan.hop];
  })).toEqual(['hop', 'instep', true]);
});

import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
type Pk={controller:Pick<GameController,'saveSettings'|'practiceNext'|'practiceRetry'>&{sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame};

test('varied run-up practice changes approach on fresh attempts but retries the exact same one',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  const run=page.getByRole('group',{name:'Run-up',exact:true}).getByRole('button',{name:'Vary each kick',exact:true});
  await run.click();await expect(run).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.practice-personal-best')).toHaveCount(0);
  await page.locator('.panel footer .big').click();
  const setup=()=>page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;return {run:c.sim.runUp,seed:c.sim.o.seed,setting:store.getState().settings.practice.runUp};});
  const first=await setup();expect(first.setting).toBe('mixed');
  const finish=()=>page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false);
  });
  await finish();await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceRetry());
  expect(await setup()).toEqual(first);
  await finish();await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  const next=await setup();expect(next.run).not.toBe(first.run);expect(next.seed).not.toBe(first.seed);
  await finish();await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-summary')).toContainText('Vary each kick');
  expect(await page.evaluate(()=>{const g=(window.__pk as unknown as Pk).store.getState();return {records:g.records.length,practice:g.settings.practiceRecords.length};})).toEqual({records:0,practice:0});
  const history=page.locator('.practice-recent li button');
  await history.first().click();
  await page.locator('.practice-retry-attempt').click();
  expect(await setup()).toEqual(first);
  await finish();
  await page.locator('.practice-review-return').click();
  await expect(page.locator('.practice-summary-score b')).toContainText('/3');
  await expect(page.locator('.practice-recent li')).toHaveCount(3);
  const rows=page.locator('.practice-runup-breakdown li');
  await expect(rows).toHaveCount(2);
  const chosen=page.locator(`.practice-runup-breakdown li[data-run-up="${first.run}"]`);
  await expect(chosen.locator('b')).toContainText('/2');
  await chosen.getByRole('button').click();
  const fixed=await setup();expect(fixed.run).toBe(first.run);expect(fixed.setting).toBe('mixed');
});
