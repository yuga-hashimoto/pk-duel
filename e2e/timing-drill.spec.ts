import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {ReleaseGrade} from '../src/core/releaseReport';
interface Pk {controller:Pick<GameController,'saveSettings'|'practiceNext'|'quit'> &{sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame}

test('timing practice scores actual release decisions, independent of goals, and keeps distinct records',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  await page.getByRole('group',{name:'Drill objective',exact:true}).getByRole('button',{name:'Release timing',exact:true}).click();
  await expect(page.getByRole('group',{name:'Target area',exact:true})).toHaveCount(0);
  await page.locator('.levels button').filter({hasText:/^Legend$/}).click();await page.locator('.panel footer .big').click();
  const progress=page.locator('.practice-progress');
  await expect(progress).toContainText('Within timing band 0/0');
  const finish=(grade:ReleaseGrade)=>page.evaluate(grade=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    const threshold=grade==='early'?-.55:grade==='within'?-.15:-.025;
    for(let i=0;i<1600&&!s.result;i++){
      const shot=grade!=='none'&&s.armed&&s.t>=threshold?{technique:'inside' as const,aim:{x:2,y:1},power:.8,curl:0}:null;
      s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    // Real release timing is captured by simulation. Deliberately make the
    // outcome disagree so an accidental goal-based counter cannot pass.
    s.result.outcome=grade==='within'?'saved':'goal';
    c.onResult();c.afterResult(false);
    const g=store.getState();return {grade:g.hud.releaseDrill?.grade,progress:g.hud.practice,records:g.records.length,practiceRecords:g.settings.practiceRecords};
  },grade);
  expect(await finish('late')).toMatchObject({grade:'late',progress:{successes:0,attempts:1},records:0});
  await expect(page.locator('.release-drill-result')).toContainText('Timing accuracy penalty');
  const next=()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  await next();const within=await finish('within');
  expect(within).toMatchObject({grade:'within',progress:{successes:1,attempts:2,best:1},records:0});
  expect(within.practiceRecords).toHaveLength(1);
  expect(JSON.parse(within.practiceRecords[0]!.key)[11]).toBe('timing');
  await expect(page.locator('.release-drill-result')).toHaveAttribute('data-correct','true');
  await next();expect(await finish('early')).toMatchObject({grade:'early',progress:{successes:1,attempts:3},records:0});
  await next();expect(await finish('none')).toMatchObject({grade:'none',progress:{successes:1,attempts:4},records:0});
  expect(await progress.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await page.locator('.last-practice').click();await expect(progress).toContainText('Within timing band 0/0');
});
