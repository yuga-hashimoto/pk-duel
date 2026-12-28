import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {KickSim,Input} from '../src/core/session';
import {cardOf} from '../src/core/cards';
import type {Technique} from '../src/core/types';

interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
interface Simulation {sim:KickSim;onResult():void;afterResult(skipped:boolean):void}
const card=cardOf('sofia_vale')!;
if(card.kind!=='taker')throw Error('Expected a taker');
const signature=card.signature;
const alternate:Technique=signature==='curl'?'knuckle':'curl';

test('card trial reports actual accepted kicks and no release separately, excluding an unfinished attempt',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller,store,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'en',tutorialDone:true,technique:'inside'});
    const state={profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};
    store.getState().set({screen:'team'});controller.startCardTrial('sofia_vale');
    return state;
  });
  const outcomes=[];
  for(const [i,technique] of [signature,alternate,null].entries()){
    if(i)await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());
    const played=await page.evaluate((technique)=>{
      const c=(window.__pk as unknown as PK).controller as unknown as Simulation,s=c.sim;
      for(let i=0;i<1600&&!s.result;i++){
        const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
        if(technique&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique,aim:{x:2.7,y:1},power:.8,curl:0};
        s.step(input);
      }
      if(!s.result)throw Error('Kick did not finish');
      const actual={technique:s.releaseAnalysis?s.result.technique:null,outcome:s.result.outcome};
      c.onResult();c.afterResult(false);return actual;
    },technique);
    expect(played.technique).toBe(technique);
    outcomes.push(played.outcome);
  }
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());
  await page.waitForFunction(()=>(window.__pk as unknown as PK).store.getState().hud.choosing);
  await page.locator('.pause').click();
  await page.locator('.veil .practice-finish').click();
  const report=page.locator('.trial-technique-breakdown');
  await expect(report.locator('li')).toHaveCount(3);
  await expect(report.locator(`[data-technique="${signature}"] b`)).toHaveText(`${Number(outcomes[0]==='goal')}/1`);
  await expect(report.locator(`[data-technique="${signature}"] small`)).toContainText('Signature kick');
  await expect(report.locator(`[data-technique="${alternate}"] b`)).toHaveText(`${Number(outcomes[1]==='goal')}/1`);
  await expect(report.locator('[data-technique="none"] b')).toHaveText(`${Number(outcomes[2]==='goal')}/1`);
  await expect(report.locator('[data-technique="inside"]')).toHaveCount(0);
  await expect(page.locator('.practice-recent li')).toHaveCount(3);
  await expect(page.locator('.practice-recent-technique')).toHaveText('No release recorded');
  await page.locator('.practice-recent li:first-child button').click();
  await expect(page.locator('.practice-recent-technique')).toContainText('Signature kick');
  expect(await report.evaluate(el=>[...el.querySelectorAll('li')].every(li=>{
    const r=li.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&li.scrollWidth<=li.clientWidth+1;
  }))).toBe(true);
  expect(await page.evaluate(()=>{
    const {store,club}=window.__pk as unknown as PK;
    return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};
  })).toEqual(before);
});
