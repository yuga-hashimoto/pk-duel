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
    c.onResult();c.afterResult(false);return store.getState().hud.releaseDrill?.grade;
  },within);
  for(let i=0;i<3;i++){
    if(i)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
    expect(await finish(true)).toBe('within');
  }
  await expect(page.locator('.practice-advance')).toBeVisible();
  await page.locator('.practice-advance').click();
  await expect(page.locator('.practice-pace')).toContainText('100%');
  expect(await finish(false)).toBe('late');
  await page.locator('.drill-controls .practice-finish').click();
  const summary=page.locator('.practice-summary');
  await expect(page.locator('.panel h2')).toHaveText('Practice summary');
  await expect(summary).toContainText('Within timing band');await expect(summary.locator('.practice-summary-score b')).toHaveText('3/4');
  await expect(summary.locator('.practice-summary-score strong')).toHaveText('75%');
  await expect(summary.locator('.practice-pace-breakdown li')).toHaveCount(2);
  await expect(summary.locator('[data-pace="0.75"] b')).toHaveText('3/3');
  await expect(summary.locator('[data-pace="1"] b')).toHaveText('0/1');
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
});
