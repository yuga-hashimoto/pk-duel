import { expect,test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { KickSim,Input } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface Pk {
  controller:Pick<GameController,'saveSettings'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};
  store:typeof useGame;
}

test('practice shows the real goal-line course with the correct camera side and keeps retries unranked',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'ja',tutorialDone:true}));
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:'反復練習'}).click();
  if(!isMobile) await page.locator('.panel').getByRole('button',{name:'シューター',exact:true}).click();
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  const data=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.o.human==='shooter'&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      if(s.o.human==='keeper'&&s.phase==='runup'&&s.t>-.15)input.dive={x:2.7,y:1};
      s.step(input);
    }
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false); // Practice holds this result, rather than advancing to a new shot.
    return {r:s.result,release:s.releaseAnalysis,seed:s.o.seed,role:s.o.human,records:store.getState().records.length};
  });
  expect(data.records).toBe(0);
  await page.locator('.course-open').click();
  const dialog=page.getByRole('dialog',{name:'コース比較'});
  await expect(dialog).toBeVisible();
  const x=(data.role==='keeper'?-1:1)*data.r.target.x;
  const aim=`${x>0?'+':''}${x.toFixed(2)} / ${data.r.target.y.toFixed(2)} m`;
  await expect(dialog.locator('.course-legend > div').first()).toContainText(aim);
  await expect(dialog.locator('svg [data-kind=crossing]')).toHaveCount(data.r.crossing?1:0);
  if(!data.r.crossing)await expect(dialog).toContainText('ゴールライン未到達');
  if(data.role==='shooter'){
    await expect(dialog.locator('.release-analysis')).toBeVisible();
    if(data.release){
      await expect(dialog.locator('.release-analysis')).toContainText(`${data.release.beforeContactMs}ms前`);
      await expect(dialog.locator('.release-analysis')).toContainText(`${data.release.lateWindowMs}ms後`);
    }else await expect(dialog.locator('.release-analysis')).toContainText('リリース記録なし');
  }else await expect(dialog.locator('.release-analysis')).toHaveCount(0);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await dialog.getByRole('button',{name:'閉じる'}).click();
  await expect(dialog).toHaveCount(0);
  await page.locator('.drill-controls button').filter({hasText:'同じ条件で再挑戦'}).click();
  await expect(page.locator('.course-open')).toHaveCount(0);
  expect(await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    return {seed:c.sim.o.seed,records:store.getState().records.length};
  })).toEqual({seed:data.seed,records:0});
});
