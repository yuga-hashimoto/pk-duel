import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'saveSettings'|'practiceNext'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame}

test('a finished drill summarizes completed objective attempts and can start a fresh session',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  await page.getByRole('group',{name:'Speed',exact:true}).getByRole('button',{name:'75%',exact:true}).click();
  await page.getByRole('group',{name:'Drill objective',exact:true}).getByRole('button',{name:'Release timing',exact:true}).click();
  await page.locator('.levels button').filter({hasText:/^Legend$/}).click();await page.locator('.panel footer .big').click();
  await page.locator('.pause').click();await expect(page.getByRole('button',{name:'Finish drill',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  const finish=(within:boolean)=>page.evaluate(within=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const shot=s.armed&&s.t>=(within?-.15:-.025)?{technique:'inside' as const,aim:{x:2,y:1},power:.8,curl:0}:null;
      s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');s.result.outcome=within?'saved':'goal';
    c.onResult();c.afterResult(false);return {grade:store.getState().hud.releaseDrill?.grade,before:s.releaseAnalysis?.beforeContactMs,speed:Math.round(s.result.speed*3.6)};
  },within);
  const measures:Awaited<ReturnType<typeof finish>>[]=[];
  for(let i=0;i<3;i++){
    if(i)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
    const r=await finish(true);expect(r.grade).toBe('within');measures.push(r);
  }
  await expect(page.locator('.practice-advance')).toBeVisible();
  await page.locator('.practice-advance').click();
  await expect(page.locator('.practice-pace')).toContainText('100%');
  const late1=await finish(false);expect(late1.grade).toBe('late');measures.push(late1);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  const late2=await finish(false);expect(late2.grade).toBe('late');measures.push(late2);
  await page.locator('.drill-controls .practice-finish').click();
  const summary=page.locator('.practice-summary');
  await expect(page.locator('.panel h2')).toHaveText('Practice summary');
  await expect(summary).toContainText('Within timing band');await expect(summary.locator('.practice-summary-score b')).toHaveText('3/5');
  await expect(summary.locator('.practice-summary-score strong')).toHaveText('60%');
  await expect(summary.locator('.practice-new-best')).toContainText('New personal best!');
  await expect(summary.locator('.practice-pace-breakdown li')).toHaveCount(2);
  await expect(summary.locator('.practice-pace-breakdown [data-pace="0.75"] b')).toHaveText('3/3');
  await expect(summary.locator('.practice-pace-breakdown [data-pace="1"] b')).toHaveText('0/2');
  const recent=summary.locator('.practice-recent li');
  await expect(recent).toHaveCount(5);
  expect(await recent.evaluateAll(rows=>rows.map(r=>[(r as HTMLElement).dataset.achieved,(r as HTMLElement).dataset.outcome,(r as HTMLElement).dataset.pace]))).toEqual([['true','saved','0.75'],['true','saved','0.75'],['true','saved','0.75'],['false','goal','1'],['false','goal','1']]);
  await expect(summary.locator('.practice-common-failure')).toContainText('Timing accuracy penalty');
  await expect(summary.locator('.practice-common-failure')).toContainText('2×');
  const detail=summary.locator('.practice-recent-detail');
  await expect(detail).toHaveAttribute('data-attempt','5');
  await expect(detail).toContainText(`${measures[4]!.before} ms before contact`);await expect(detail).toContainText(`${measures[4]!.speed} km/h`);
  await expect(detail).toContainText('Timing accuracy penalty');
  await recent.first().locator('button').click();
  await expect(detail).toHaveAttribute('data-attempt','1');
  await expect(detail).toContainText(`${measures[0]!.before} ms before contact`);await expect(detail).toContainText(`${measures[0]!.speed} km/h`);
  await expect(detail).toContainText('Within timing band 1/1');
  await expect(detail).not.toContainText('Timing accuracy penalty');
  await recent.nth(3).locator('button').click();
  await expect(detail).toHaveAttribute('data-attempt','4');
  await expect(detail).toContainText('100%');
  await expect(detail).toContainText('Timing accuracy penalty');
  expect(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(0);
  await page.locator('.practice-summary-repeat').click();
  await expect(page.locator('.practice-progress')).toContainText('Within timing band 0/0');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().practiceSummary)).toBeNull();
});

test('a five-kick practice set retains the final replay and ends with exactly five completed attempts',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=19');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  await page.getByRole('group',{name:'Kicks',exact:true}).getByRole('button',{name:'5',exact:true}).click();
  await page.getByRole('group',{name:'Drill objective',exact:true}).getByRole('button',{name:'Release timing',exact:true}).click();
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  const finish=()=>page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const shot=s.armed&&s.t>=-.15?{technique:'inside' as const,aim:{x:2,y:1},power:.8,curl:0}:null;
      s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false);
  });
  for(let i=1;i<=5;i++){
    if(i>1)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
    await finish();await expect(page.locator('.practice-set-progress')).toHaveText('Kicks '+i+'/5');
  }
  await expect(page.getByText('Practice set complete!',{exact:true})).toBeVisible();
  await expect(page.locator('.drill-controls').getByRole('button',{name:'Next',exact:true})).toHaveCount(0);
  await page.locator('.drill-controls').getByRole('button',{name:'Review',exact:true}).click();
  await expect(page.locator('.drill-controls .replay-rate')).toBeVisible();
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 5/5');
  await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-summary')).toContainText('5/5');
  await expect(page.locator('.practice-summary .practice-set-complete')).toBeVisible();
  const first=await page.locator('.practice-summary-score b').textContent();
  await expect(page.locator('.practice-set-comparison')).toHaveCount(0);
  await expect(page.locator('.practice-new-best')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(0);
  await page.locator('.practice-summary-repeat').click();
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  for(let i=1;i<=5;i++){
    if(i>1)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
    await finish();
  }
  await page.locator('.drill-controls .practice-finish').click();
  const second=await page.locator('.practice-summary-score b').textContent();
  await expect(page.locator('.practice-set-comparison')).toHaveText('Previous '+first+' → '+second);
  await expect(page.locator('.practice-new-best')).toHaveCount(0);
});

test('manual keeper bait practice measures the real CPU response and remembers the objective',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,difficulty:'world'}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Goalkeeper',exact:true}).click();
  await page.getByRole('group',{name:'Drill objective',exact:true}).getByRole('button',{name:'Bait the shooter',exact:true}).click();
  await page.locator('.practice-presets-toggle').click();
  await page.locator('[data-preset="0"] .preset-save').click();
  await expect(page.locator('[data-preset="0"]')).toContainText('Bait the shooter');
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.practice-progress')).toContainText('Reacted to the feint 0/0');
  const result=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    let sent=false;
    for(let i=0;i<1600&&!s.result;i++){
      const feint=s.phase==='runup'&&s.t>=-1.25&&!sent?1:0;if(feint)sent=true;
      s.step({start:true,look:0,feint,shot:null,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    const success=s.result.decisions.some(d=>d.by==='shooter'&&d.strategy==='baited')&&(s.result.keeperFeints?.count??0)>0;
    s.result.outcome=success?'goal':'saved';c.onResult();c.afterResult(false);
    const g=store.getState();
    return {success,bait:s.o.cfg.bait,punish:s.o.cfg.punish,feints:s.result.keeperFeints?.count,progress:g.hud.practice,records:g.records.length,practiceRecords:g.settings.practiceRecords,objective:g.settings.practice.keeperObjective,difficulty:g.settings.difficulty};
  });
  expect(result).toMatchObject({bait:5,punish:0,feints:1,records:0,objective:'bait',difficulty:'world',progress:{attempts:1,successes:Number(result.success)}});
  expect(result.practiceRecords).toHaveLength(Number(result.success));
  if(result.success)expect(JSON.parse(result.practiceRecords[0]!.key)[11]).toBe('bait');
  await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-summary-score')).toContainText('Reacted to the feint');
  await expect(page.locator('.practice-summary-score b')).toHaveText(Number(result.success)+'/1');
  // The physical result was deliberately the opposite of the bait objective.
  await expect(page.locator('.practice-summary [data-keeper-stat="on-target"] strong')).toHaveText(result.success?'0% · 0/1':'100% · 1/1');
  await expect(page.locator('.practice-summary [data-keeper-stat="no-goal"] strong')).toHaveText(result.success?'0% · 0/1':'100% · 1/1');
  await page.reload();await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await expect(page.locator('.last-practice')).toContainText('Bait the shooter');
  await page.locator('.last-practice').click();
  await expect(page.locator('.practice-progress')).toContainText('Reacted to the feint 0/0');
});
