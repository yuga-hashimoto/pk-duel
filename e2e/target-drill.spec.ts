import { expect,test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { KickSim } from '../src/core/session';
import type { KickResult, Vec2 } from '../src/core/types';
import type { useGame } from '../src/app/store';
import type { GameView } from '../src/render/gameView';

interface Pk {
  controller: Pick<GameController,'saveSettings'|'practiceNext'|'practiceRetry'|'quit'|'startMatch'> & {sim:KickSim;onResult():void};
  store:typeof useGame; view:GameView & {targetCorners?:Set<string>};
}
test('shooter placement drill scores only actual goals in the chosen area and remembers its target',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  const open=async()=>{
    await page.locator('.solo-line').click();
    await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  };
  await open();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  const select=page.getByRole('group',{name:'Target area',exact:true});
  await expect(select.getByRole('button',{name:'Free shooting',exact:true})).toHaveAttribute('aria-pressed','true');
  await select.getByRole('button',{name:'low left',exact:true}).click();
  await page.evaluate(()=>{
    const {view}=window.__pk as unknown as Pk, project=view.project.bind(view);
    view.targetCorners=new Set();
    view.project=(x,y,z,p)=>{
      if(z===0&&[-3.66,-1.22].includes(x)&&[0,1.15].includes(y))view.targetCorners!.add(`${x},${y}`);
      return project(x,y,z,p);
    };
  });
  await page.locator('.panel footer .big').click();
  await expect.poll(()=>page.evaluate(()=>(window.__pk as unknown as Pk).view.targetCorners!.size)).toBe(4);
  await expect(page.locator('.target-drill-aim')).toContainText('low left');
  await expect(page.locator('.practice-progress')).toContainText('Target hits 0/0');
  const finish=async(outcome:KickResult['outcome'],crossing:Vec2|null,aim:Vec2)=>page.evaluate(({outcome,crossing,aim})=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome=outcome;s.result.crossing=crossing;s.result.target=aim;c.onResult();
    const g=store.getState();
    return {target:g.hud.targetDrill,progress:g.hud.practice,records:g.records.length};
  },{outcome,crossing,aim});
  expect(await finish('goal',{x:-2.5,y:.6},{x:2.5,y:2})).toEqual({target:{zone:0,hit:true},progress:{successes:1,attempts:1,streak:1,best:1},records:0});
  await expect(page.locator('.target-drill-result')).toContainText('Target hit');
  await page.locator('.drill-controls button').filter({hasText:'Retry same setup'}).click();
  await expect(page.locator('.target-drill-aim')).toContainText('low left');
  expect(await finish('goal',{x:2.5,y:2},{x:-2.5,y:.6})).toEqual({target:{zone:0,hit:false},progress:{successes:1,attempts:2,streak:0,best:1},records:0});
  await expect(page.locator('.target-drill-result')).toContainText('Target missed');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  expect(await finish('saved',{x:-2.5,y:.6},{x:-2.5,y:.6})).toMatchObject({target:{zone:0,hit:false},progress:{successes:1,attempts:3},records:0});
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await page.reload();await page.waitForSelector('.title');
  await open();
  await expect(select.getByRole('button',{name:'low left',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect(page.locator('.target-drill-aim')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(0);
});
