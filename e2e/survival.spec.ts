import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';
import type { useClub } from '../src/app/club';

interface SurvivalPage {
  controller: { sim: KickSim; onResult(): void; advance(): void; quit(): void };
  store: typeof useGame; club: typeof useClub;
}
test('the goal streak arcade run continues until a miss, records a completed best and remains unranked', async ({page,isMobile}) => {
  if (isMobile) await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,soloLength:3,difficulty:'beginner'}));
  await page.locator('.solo-line').click();
  const entry=page.locator('.survival-entry');
  await expect(entry).toContainText('Goal streak challenge');
  await expect(entry).toContainText('Best 0');
  expect(await entry.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const balance=await page.evaluate(()=>(window.__pk as unknown as SurvivalPage).club.getState().profile.coins);
  await entry.click();
  await expect(page.locator('.score .dots i')).toHaveCount(5);
  await expect(page.locator('.score .meta')).toContainText('Pro');
  const play=async (wins:number,miss:boolean)=>page.evaluate(({wins,miss})=>{
    const {controller:c,store,club}=window.__pk as unknown as SurvivalPage;
    for(let i=0;i<wins+(miss?1:0);i++){
      if(store.getState().screen!=='play')throw Error('Streak ended prematurely');
      const s=c.sim;
      if(s.o.shooter.id!=='aoi'||s.o.human!=='shooter')throw Error('Fixed taker or role changed');
      for(let n=0;n<1200&&!s.result;n++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome=i===wins?'saved':'goal';
      c.onResult();c.advance();
    }
    const g=store.getState();
    return {screen:g.screen,records:g.records.length,best:g.settings.survivalBest,result:g.result?.survival??null,
      score:g.result?.you.filter(Boolean).length??null,difficulty:g.settings.difficulty,coins:club.getState().profile.coins};
  },{wins,miss});
  expect(await play(6,true)).toEqual({screen:'result',records:0,best:6,result:{score:6,best:6,newBest:true},score:6,difficulty:'beginner',coins:balance});
  await expect(page.locator('.survival-best')).toContainText('New personal best!');
  await expect(page.locator('.res-kicks li')).toHaveCount(7);
  await page.locator('.res-foot .big').click();
  expect(await play(1,true)).toEqual({screen:'result',records:0,best:6,result:{score:1,best:6,newBest:false},score:1,difficulty:'beginner',coins:balance});
  await expect(page.locator('.survival-best')).toHaveText('Best 6');
  await page.locator('.res-foot .big').click();
  expect(await play(7,false)).toMatchObject({screen:'play',records:0,best:6,coins:balance});
  await page.evaluate(()=>(window.__pk as unknown as SurvivalPage).controller.quit());
  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await expect(entry).toContainText('Best 6');
});
