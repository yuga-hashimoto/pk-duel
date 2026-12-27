import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {KickRecord} from '../src/core/types';
import type {useGame} from '../src/app/store';
import {zoneIndex} from '../src/core/stats';
type Pk={controller:Pick<GameController,'saveSettings'|'practiceNext'>&{sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame};

test('a keeper perspective map cell launches an isolated real CPU zone drill without changing match preferences',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const record:KickRecord={at:1,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:false,outcome:'goal',target:{x:2.5,y:.5},crossing:{x:2.5,y:.5},speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:150,timingErrorMs:null,decisions:[]};
  await page.evaluate(record=>{
    const {controller:c,store}=window.__pk as unknown as Pk;c.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'});
    store.getState().set({screen:'stats',statsRole:'keeper',records:[record]});
  },record);
  await page.locator('.goal [data-practice-zone="2"]').click(); // keeper's screen-left, world-right
  await expect(page.locator('.keeper-practice-zone')).toContainText('low left');
  for(let i=0;i<3;i++){
    const actual=await page.evaluate(()=>{
      const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      const aim=s.result.decisions.find(d=>d.by==='shooter')!.target;
      c.onResult();c.afterResult(false);
      const g=store.getState();return {aim,records:g.records.length,difficulty:g.settings.difficulty};
    });
    expect(zoneIndex(actual.aim)).toBe(2);expect(actual.records).toBe(1);expect(actual.difficulty).toBe('pro');
    if(i===2){
      await page.locator('.course-open').click();
      const dialog=page.getByRole('dialog',{name:'Shot map'});
      const rect=dialog.locator('svg [data-keeper-zone="2"]');
      await expect(rect).toHaveCount(1);
      expect(Number(await rect.getAttribute('x'))).toBeCloseTo(40.2);
      await expect(dialog.locator('.course-keeper-target')).toContainText('low left');
      await expect(dialog.locator('.course-target')).toHaveCount(0);
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
    }
    if(i<2)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  }
});
