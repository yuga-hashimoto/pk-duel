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

test('the goalkeeper goal map and strength labels use the goalkeeper camera perspective',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const base:KickRecord={at:1,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:true,outcome:'saved',target:{x:2.5,y:.5},crossing:{x:2.5,y:.5},speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:150,timingErrorMs:null,decisions:[]};
  const records:KickRecord[]=[base,base,base,...Array.from({length:3},()=>({...base,success:false,outcome:'goal' as const,target:{x:-2.5,y:.5},crossing:{x:-2.5,y:.5}}))];
  await page.evaluate(records=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true});
    (window.__pk.store as unknown as typeof useGame).getState().set({screen:'stats',statsRole:'keeper',records});
  },records);
  const cells=page.locator('.goal [data-practice-zone]');
  await expect(cells.nth(3)).toHaveAttribute('aria-label',/low left 3\/3/);
  await expect(cells.nth(5)).toHaveAttribute('aria-label',/low right 0\/3/);
  await expect(page.locator('.verdict')).toContainText('Strong: low left');
  await expect(page.locator('.verdict')).toContainText('Weak: low right');
});
