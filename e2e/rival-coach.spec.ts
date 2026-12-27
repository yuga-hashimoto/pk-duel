import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}

test('records recommend an isolated practice with a repeatedly difficult actual rival',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'});
    c.startMatch({mode:'keeper',difficulty:'pro',opponent:'vega',soloLength:5});
    for(let i=0;i<5;i++){
      const s=c.sim;
      for(let j=0;j<1600&&!s.result;j++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome='goal';c.onResult();c.advance();
    }
    if(store.getState().screen!=='result')throw Error('Series did not finish');
  });
  await page.locator('.res-foot').getByRole('button',{name:'Records',exact:true}).click();
  const coach=page.locator('.rival-coach[data-rival="vega"]');
  await expect(coach).toContainText('0/5');await expect(coach).toContainText('Pro');
  await coach.click();
  await expect(page.locator('.practice-pace')).toContainText('75%');
  expect(await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    return {shooter:c.sim.o.shooter.id,role:c.sim.o.human,difficulty:store.getState().hud.difficulty,records:store.getState().records.length};
  })).toEqual({shooter:'vega',role:'keeper',difficulty:'pro',records:5});
  await page.locator('.pause').click();await page.locator('.veil .stats-return').click();
  await expect(coach).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(5);
});
