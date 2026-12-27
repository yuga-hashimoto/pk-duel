import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:Pick<GameController,'startMatch'|'saveSettings'|'showcase'> & {sim:KickSim;flow:unknown;stage:string;showing:string|null;onResult():void;advance():void};store:typeof useGame}

test('leaving normal CPU results releases the match so the title and card showcase work again',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startMatch({mode:'keeper',difficulty:'pro',opponent:null,soloLength:3});
    for(let k=0;k<3;k++){
      const s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.advance();
    }
  });
  await expect(page.locator('.res-foot')).toBeVisible();
  const before=await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length);
  if(isMobile){
    await page.locator('.res-alt').getByRole('button',{name:'Quit to title',exact:true}).click();
  }else{
    await page.locator('.res-alt').getByRole('button',{name:'Records',exact:true}).click();
    await expect(page.locator('.tabs').getByRole('button',{name:'Goalkeeper',exact:true})).toHaveAttribute('aria-pressed','true');
    await page.locator('.panel header .back').click();
  }
  await expect(page.locator('.title')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).controller.flow===null)).toBe(true);
  const shown=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.showcase('aoi');
    return {stage:c.stage,showing:c.showing,records:store.getState().records.length};
  });
  expect(shown).toEqual({stage:'show',showing:'aoi',records:before});
});
