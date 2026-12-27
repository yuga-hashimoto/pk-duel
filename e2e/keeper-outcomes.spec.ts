import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';
import type {KickRecord} from '../src/core/types';

test('keeper records distinguish on-target saves from all no-goal kicks and respect the level filter',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const base:KickRecord={at:1,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:true,outcome:'saved',target:{x:2,y:1},crossing:null,speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:150,timingErrorMs:null,decisions:[]};
  const records:KickRecord[]=[base,{...base,success:false,outcome:'goal'},{...base,success:false,outcome:'miss'},{...base,success:false,outcome:'post'},{...base,difficulty:'legend',success:false,outcome:'goal'}];
  await page.evaluate(records=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true});
    (window.__pk.store as unknown as typeof useGame).getState().set({screen:'stats',statsRole:'keeper',records});
  },records);
  const card=page.locator('.keeper-outcome-report'),on=card.locator('[data-keeper-stat="on-target"]'),no=card.locator('[data-keeper-stat="no-goal"]');
  await expect(on).toContainText('1/3');await expect(no).toContainText('3/5');
  await page.locator('.stats-difficulty-scope [data-scope="pro"]').click();
  await expect(on).toContainText('1/2');await expect(on).toContainText('50%');
  await expect(no).toContainText('3/4');await expect(no).toContainText('75%');
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
