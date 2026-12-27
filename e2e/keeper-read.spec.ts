import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {
  controller:Pick<GameController,'saveSettings'|'practiceNext'|'practiceRetry'|'quit'|'startMatch'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};
  store:typeof useGame;
}
// CI uses software WebGL; keep each assertion/poll's own deadline, but allow
// the complete multi-step interaction (including reload/tutorial transitions).
test.describe.configure({ timeout: 150_000 });

test('keeper practice rewards pre-contact direction prediction, not a late save or execution error',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  const open=async()=>{
    await page.locator('.solo-line').click();
    await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  };
  await open();
  const objective=page.getByRole('group',{name:'Drill objective',exact:true});
  await expect(objective.getByRole('button',{name:'Saves',exact:true})).toHaveAttribute('aria-pressed','true');
  await objective.getByRole('button',{name:'Read the direction',exact:true}).click();
  await page.locator('.panel footer .big').click();
  const progress=page.locator('.practice-progress');
  await expect(progress).toContainText('Correct reads 0/0');
  const finish=async(timing:'before'|'after'|'none',correct:boolean)=>page.evaluate(({timing,correct})=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const dive=!s.keeper.dive&&((timing==='before'&&s.phase==='runup'&&s.t>=-.2)||(timing==='after'&&s.phase==='flight'))?{x:2.5,y:1}:null;
      s.step({start:true,look:0,feint:0,shot:null,dive,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    // Real simulation recorded the phase; make direction and outcome stable to verify the independent training metric.
    if(s.result.keeperTarget)s.result.keeperTarget={x:correct?s.result.target.x:s.result.target.x>=0?-2.5:2.5,y:1};
    s.result.outcome=timing==='before'&&correct?'goal':'saved';
    c.onResult();c.afterResult(false);
    const g=store.getState();
    return {before:s.keeperBeforeContact,verdict:g.hud.readDrill?.result?.verdict,progress:g.hud.practice,records:g.records.length};
  },{timing,correct});
  expect(await finish('before',true)).toEqual({before:true,verdict:'correct',progress:{successes:1,attempts:1,streak:1,best:1},records:0});
  await expect(page.locator('.read-drill-result')).toContainText('Correct read');
  await page.locator('.drill-controls button').filter({hasText:'Retry same setup'}).click();
  expect(await finish('before',false)).toEqual({before:true,verdict:'wrong',progress:{successes:1,attempts:2,streak:0,best:1},records:0});
  await expect(page.locator('.read-drill-result')).toContainText('Wrong direction');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  expect(await finish('after',true)).toMatchObject({before:false,verdict:'late',progress:{successes:1,attempts:3},records:0});
  await expect(page.locator('.read-drill-result')).toContainText('After contact');
  const read=await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().hud.readDrill!.result!);
  await page.locator('.course-open').click();
  const shotMap=page.getByRole('dialog',{name:'Shot map'});
  await expect(shotMap.locator('.read-analysis')).toContainText('After contact');
  const label=(side:number|null)=>side===null?'No input':side<0?'Left':side>0?'Right':'Centre';
  await expect(shotMap.locator('[data-read-intended]')).toContainText(label(read.side),{ignoreCase:true});
  await expect(shotMap.locator('[data-read-choice]')).toContainText(label(read.choice),{ignoreCase:true});
  expect(read.commitMs).not.toBeNull();
  await expect(shotMap.locator('[data-read-time]')).toContainText(`${read.commitMs!>0?'+':''}${read.commitMs}ms`);
  expect(await shotMap.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await shotMap.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  expect(await finish('none',false)).toMatchObject({before:null,verdict:'noCommit',progress:{successes:1,attempts:4},records:0});
  await expect(page.locator('.read-drill-result')).toContainText('No committed dive');
  await expect(page.locator('.read-drill-result')).toContainText('No input');
  await page.locator('.course-open').click();
  await expect(shotMap.locator('[data-read-choice]')).toContainText('No input');
  await expect(shotMap.locator('[data-read-time]')).toContainText('–');
  await shotMap.getByRole('button',{name:'Close',exact:true}).click();
  expect(await progress.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await page.reload();await page.waitForSelector('.title');await open();
  await expect(objective.getByRole('button',{name:'Read the direction',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.startMatch({mode:'keeper',difficulty:'beginner',opponent:'aoi'}));
  await expect(page.locator('.practice-progress')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(0);
});
