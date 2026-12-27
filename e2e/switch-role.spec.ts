import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:Pick<GameController,'startMatch'|'saveSettings'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}
test('a finished CPU solo series can immediately switch roles with its own difficulty and length',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',difficulty:'legend',soloLength:10,tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'pro',opponent:'mizuno',soloLength:3});
  });
  const finish=()=>page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    for(let k=0;k<3;k++){
      const s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.advance();
    }
    const g=store.getState();
    return {screen:g.screen,role:g.result?.mode,count:g.records.length,kicks:g.result?.you.length};
  });
  expect(await finish()).toEqual({screen:'result',role:'shooter',count:3,kicks:3});
  const button=page.locator('.res-switch');
  await expect(button).toHaveText('Switch to Goalkeeper');
  expect(await button.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
  await button.click();
  await expect(page.locator('.score .side.you .dots i')).toHaveCount(3);
  const mode=()=>page.evaluate(()=>{
    const g=(window.__pk as unknown as Pk).store.getState();
    return {mode:g.hud.mode,level:g.hud.difficulty,total:g.hud.total,records:g.records.length,preference:g.settings.difficulty,length:g.settings.soloLength};
  });
  expect(await mode()).toEqual({mode:'keeper',level:'pro',total:3,records:3,preference:'legend',length:10});
  expect(await finish()).toEqual({screen:'result',role:'keeper',count:6,kicks:3});
  await expect(button).toHaveText('Switch to Shooter');await button.click();
  expect(await mode()).toEqual({mode:'shooter',level:'pro',total:3,records:6,preference:'legend',length:10});
});
