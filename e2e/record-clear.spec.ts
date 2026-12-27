import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}

test('failed record deletion preserves the records and shows a warning',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'pro',opponent:'silva',soloLength:3});
    for(let i=0;i<3;i++){
      const s=c.sim;
      for(let j=0;j<1600&&!s.result;j++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.advance();
    }
    const clear=IDBObjectStore.prototype.clear;
    IDBObjectStore.prototype.clear=function(){
      if(this.name==='kicks')throw new DOMException('Simulated write failure','QuotaExceededError');
      return clear.call(this);
    };
  });
  await page.locator('.res-foot').getByRole('button',{name:'Records',exact:true}).click();
  const erase=page.getByRole('button',{name:'Erase records',exact:true});
  await erase.click();await erase.click();
  await expect(page.locator('.clear-failed')).toContainText('The original records have been kept.');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(3);
  await page.reload();await page.waitForSelector('.title');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(3);
});
