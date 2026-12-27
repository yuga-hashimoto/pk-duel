import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface Pk {controller:Pick<GameController,'saveSettings'|'startCardTrial'|'pause'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame;club:typeof useClub}

test('every pause action remains reachable in a short mobile or landscape viewport',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:350}:{width:480,height:270});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,club}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startCardTrial(club.getState().profile.squad.takers[0]!);
    const s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false);c.pause();
  });
  const veil=page.locator('.veil');
  await expect(veil).toBeVisible();
  const dim=await veil.evaluate(el=>({height:el.clientHeight,scroll:el.scrollHeight,overflow:getComputedStyle(el).overflowY,width:el.clientWidth,scrollWidth:el.scrollWidth}));
  expect(dim.overflow).toBe('auto');expect(dim.scroll).toBeGreaterThan(dim.height);
  expect(dim.scrollWidth).toBeLessThanOrEqual(dim.width+1);
  await expect(veil.getByRole('button',{name:'Resume',exact:true})).toBeInViewport({ratio:1});
  const last=veil.getByRole('button',{name:'Quit to title',exact:true});
  await last.scrollIntoViewIfNeeded();await expect(last).toBeInViewport({ratio:1});
  const finish=veil.getByRole('button',{name:'Finish drill',exact:true});
  await finish.scrollIntoViewIfNeeded();await expect(finish).toBeInViewport({ratio:1});await finish.click();
  await expect(page.locator('.practice-summary')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(0);
});
