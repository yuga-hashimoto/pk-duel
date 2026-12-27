import {expect,test} from '@playwright/test';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface Pk {
  controller:{sim:KickSim;onResult():void;advance():void};
  store:typeof useGame;club:typeof useClub;
}
test('sudden death challenge starts with a real empty scorecard, plays tied pairs and stays unranked',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'}));
  await page.locator('.solo-line').click();
  const entry=page.locator('.sudden-entry');await expect(entry).toContainText('Sudden death challenge');
  expect(await entry.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const coins=await page.evaluate(()=>(window.__pk as unknown as Pk).club.getState().profile.coins);
  await entry.click();await expect(page.locator('.score .side.you .dots i')).toHaveCount(1);
  await expect(page.locator('.score .side.cpu .dots i')).toHaveCount(1);
  await expect(page.locator('.score .meta')).toContainText('Sudden death');
  const activeSide=()=>page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().hud.role==='shooter'?'you':'cpu');
  const assertTurn=async()=>{
    const side=await activeSide();
    await expect(page.locator('.score .dots [aria-current="step"]')).toHaveCount(1);
    await expect(page.locator(`.score .side.${side} .dots [aria-current="step"]`)).toHaveCount(1);
  };
  await assertTurn();
  const kick=async(tied:boolean)=>page.evaluate(tied=>{
    const {controller:c,store,club}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome=tied||s.o.human==='shooter'?'goal':'miss';
    c.onResult();c.advance();const g=store.getState();
    return {screen:g.screen,records:g.records.length,coins:club.getState().profile.coins,you:g.result?.you??g.hud.you,cpu:g.result?.cpu??g.hud.cpu,kicks:g.result?.kicks.length??null,won:g.result?.won??null,suddenOnly:g.result?.suddenOnly??null};
  },tied);
  expect(await kick(true)).toMatchObject({screen:'play',records:0,coins});
  await assertTurn();
  expect(await kick(true)).toMatchObject({screen:'play',you:[true],cpu:[true],records:0,coins});
  expect(await kick(false)).toMatchObject({screen:'play',records:0,coins});
  expect(await kick(false)).toEqual({screen:'result',you:[true,true],cpu:[true,false],records:0,coins,kicks:4,won:true,suddenOnly:true});
  await expect(page.locator('.res-stage')).toContainText('Sudden death challenge');
  await expect(page.locator('.res-side .res-kicks li')).toHaveCount(4);
  // Scoreboard goals and goalkeeper saves are not the same as CPU misses.
  await expect(page.locator('[data-match-role="shooter"]')).toContainText('2/2');
  await expect(page.locator('[data-match-role="keeper"]')).toContainText('0/2');
  await expect(page.locator('[data-match-role="keeper"]')).toContainText('1/2');
  expect(await page.locator('.res-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.res-foot .big').click();
  await expect(page.locator('.score .side.you .dots i')).toHaveCount(1);
  await expect(page.locator('.score .side.cpu .dots i')).toHaveCount(1);
});
