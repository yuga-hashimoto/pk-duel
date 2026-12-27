import { expect, test } from '@playwright/test';
import type { KickRecord } from '../src/core/types';
import type { KickSim } from '../src/core/session';
import type {useClub} from '../src/app/club';
import type { useGame } from '../src/app/store';

test('shooter report launches its weak-area practice without changing manual setup or match history', async ({ page, isMobile }) => {
  if(isMobile) await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&seed=7&quality=low');
  await page.waitForSelector('.title');
  const records: KickRecord[] = Array.from({ length: 5 }, (_, i) => ({
    at:i,mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'mizuno',success:false,outcome:'saved',
    target:{x:2.4,y:2},crossing:{x:-2.4,y:.5},speed:20,keeperTarget:null,keeperCommitAt:null,
    shooterLockedAt:-.1,reactionMs:100,timingErrorMs:0,decisions:[],
  }));
  const before = await page.evaluate(records => {
    window.__pk.controller.saveSettings({language:'en',difficulty:'pro',tutorialDone:true});
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    g.set({records,screen:'stats'});
    return g.settings.practice;
  },records);
  const drill=page.locator('.coach-drill');
  await expect(drill).toContainText('high right');
  await expect(drill).toContainText('0/5');
  await drill.click();
  await expect(page.locator('.target-drill-aim')).toContainText('high right');
  await expect(page.locator('.practice-progress')).toContainText('Target hits 0/0');
  const rivals=await page.evaluate(()=>{const pk=window.__pk as unknown as {controller:{sim:KickSim};club:typeof useClub};return {cpu:pk.controller.sim.o.keeper.id,own:pk.club.getState().profile.squad.keeper};});
  expect(rivals.cpu).not.toBe(rivals.own);
  const result=await page.evaluate(()=>{
    const c=window.__pk.controller as unknown as {sim:KickSim;onResult():void;afterResult(skipped:boolean):void},s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false);
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    return {target:g.hud.targetDrill,progress:g.hud.practice,records:g.records,practice:g.settings.practice};
  });
  expect(result.target).toEqual({zone:5,hit:false});
  expect(result.progress).toEqual({successes:0,attempts:1,streak:0,best:0});
  expect(result.records).toEqual(records);
  expect(result.practice).toEqual(before);
  await page.locator('.course-open').click();
  const dialog=page.getByRole('dialog',{name:'Shot map'});
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('svg [data-target-zone="5"]')).toHaveCount(1);
  await expect(dialog.locator('.course-target')).toContainText('high right');
  await expect(dialog.locator('.course-target')).toContainText('Target missed');
  await expect(dialog.locator('.release-analysis')).toContainText('No release recorded');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await expect(dialog).toHaveCount(0);
});

test('a goal-map area opens the exact placement drill, including a course with no attempts',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&seed=17&quality=low');await page.waitForSelector('.title');
  const record:KickRecord={at:1,mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'mizuno',success:false,outcome:'saved',
    target:{x:2.4,y:2},crossing:{x:-2.4,y:.5},speed:20,keeperTarget:null,keeperCommitAt:null,
    shooterLockedAt:-.1,reactionMs:100,timingErrorMs:0,decisions:[]};
  const before=await page.evaluate(record=>{
    window.__pk.controller.saveSettings({language:'en',difficulty:'pro',tutorialDone:true});
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    g.set({records:[record],screen:'stats'});return g.settings.practice;
  },record);
  const cells=page.locator('.goal [data-practice-zone]');
  await expect(cells).toHaveCount(6);
  const zone=page.locator('.goal [data-practice-zone="0"]');
  await expect(zone).toContainText('0/0');
  await expect(zone).toHaveAccessibleName(/Practice.*low left/i);
  await zone.click();
  await expect(page.locator('.target-drill-aim')).toContainText('low left');
  expect(await page.evaluate(()=>{
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    return {target:g.hud.targetDrill,mode:g.hud.mode,difficulty:g.hud.difficulty,records:g.records,practice:g.settings.practice};
  })).toEqual({target:{zone:0,hit:null},mode:'practice',difficulty:'pro',records:[record],practice:before});
});

test('selecting a difficulty isolates goal-map counts and starts practice at that level without altering preferences',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&seed=17&quality=low');await page.waitForSelector('.title');
  const base:KickRecord={at:1,mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'mizuno',success:true,outcome:'goal',
    target:{x:2.4,y:2},crossing:{x:2.4,y:2},speed:20,keeperTarget:null,keeperCommitAt:null,
    shooterLockedAt:-.1,reactionMs:100,timingErrorMs:0,decisions:[]};
  const records=[...Array.from({length:4},(_,i)=>({...base,at:i})),...Array.from({length:5},(_,i)=>({...base,at:i+4,difficulty:'legend' as const,success:false,outcome:'saved' as const}))];
  await page.evaluate(records=>{
    window.__pk.controller.saveSettings({language:'en',difficulty:'pro',tutorialDone:true});
    (window.__pk.store as unknown as typeof useGame).getState().set({records,screen:'stats',statsRole:'shooter'});
  },records);
  const filter=page.locator('.stats-difficulty-scope'),target=page.locator('.goal [data-practice-zone="5"]');
  await expect(target).toContainText('4/9');
  await filter.locator('[data-scope="legend"]').click();
  await expect(target).toContainText('0/5');
  await expect(filter.locator('[data-scope="legend"]')).toHaveAttribute('aria-pressed','true');
  expect(await filter.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await expect(page.locator('.difficulty-report [data-difficulty="pro"]')).toContainText('4/4');
  await target.click();
  await expect(page.locator('.target-drill-aim')).toContainText('high right');
  expect(await page.evaluate(()=>{const g=(window.__pk.store as unknown as typeof useGame).getState();return {difficulty:g.hud.difficulty,setting:g.settings.difficulty,records:g.records.length};})).toEqual({difficulty:'legend',setting:'pro',records:9});
});
