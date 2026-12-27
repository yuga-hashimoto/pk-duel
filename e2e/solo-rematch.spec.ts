import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}
test('a random solo series can replay the exact opponents in order with fresh kicks and a previous-score comparison',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',difficulty:'legend',soloLength:10,tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'pro',opponent:null,soloLength:3});
  });
  const finish=()=>page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,opponents:string[]=[],seeds:number[]=[];
    for(let k=0;k<3;k++){
      const s=c.sim;opponents.push(s.o.keeper.id);seeds.push(s.o.seed);
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.advance();
    }
    const g=store.getState();return {opponents,seeds,recordCount:g.records.length,score:g.result!.you.filter(Boolean).length,previous:g.result?.rematchPrevious??null,screen:g.screen};
  });
  const first=await finish();expect(first.screen).toBe('result');expect(first.recordCount).toBe(3);
  const rematch=page.locator('.res-rematch');await expect(rematch).toHaveText('Rematch same opponents');await rematch.click();
  const g=await page.evaluate(()=>{
    const s=(window.__pk as unknown as Pk).store.getState();
    return {difficulty:s.hud.difficulty,length:s.hud.total,preference:s.settings.difficulty,savedLength:s.settings.soloLength};
  });
  expect(g).toEqual({difficulty:'pro',length:3,preference:'legend',savedLength:10});
  const second=await finish();
  expect(second.opponents).toEqual(first.opponents);
  expect(second.seeds).not.toEqual(first.seeds);
  expect(second.previous).toBe(first.score);expect(second.recordCount).toBe(6);
  await expect(page.locator('.res-rematch-comparison')).toHaveText(`Previous ${first.score}/3 → ${second.score}/3`);
  expect(await page.locator('.res-rematch').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
