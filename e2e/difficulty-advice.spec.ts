import {expect,test} from '@playwright/test';
import type {KickRecord} from '../src/core/types';
import type {useGame} from '../src/app/store';

test('two strong comparable windows offer a one-level challenge without changing the saved difficulty',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true,difficulty:'pro',soloLength:10});
    const {store}=window.__pk as unknown as {store:typeof useGame};
    const kick=(success:boolean):KickRecord=>({at:Date.now(),mode:'shooter',role:'shooter',difficulty:'pro',success,outcome:success?'goal':'saved',
      target:{x:1,y:1},crossing:null,speed:25,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.3,
      reactionMs:null,timingErrorMs:null,decisions:[],opponentId:'brandt'});
    store.getState().set({screen:'stats',records:[...Array.from({length:10},(_,i)=>kick(i<8)),...Array.from({length:10},(_,i)=>kick(i<9))]});
  });
  const advice=page.locator('.form-advice');
  await expect(advice).toContainText('Both recent 10-kick windows were strong');
  const play=advice.getByRole('button',{name:'Try 5 kicks on World class'});
  await expect(play).toBeVisible();expect(await advice.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await play.click();
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.evaluate(()=>{
    const g=(window.__pk as unknown as {store:typeof useGame}).store.getState();
    return {difficulty:g.hud.difficulty,mode:g.hud.mode,total:g.hud.total,savedDifficulty:g.settings.difficulty,savedLength:g.settings.soloLength};
  })).toEqual({difficulty:'world',mode:'shooter',total:5,savedDifficulty:'pro',savedLength:10});
});
