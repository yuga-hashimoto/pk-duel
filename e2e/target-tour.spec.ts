import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {Vec2} from '../src/core/types';

interface Pk {
  controller:Pick<GameController,'practiceNext'|'practiceRetry'|'quit'|'startMatch'> & {sim:KickSim;onResult():void};
  store:typeof useGame;
}
test('six-zone challenge advances only for cleared target areas and restarts after all six',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  const open=async()=>{await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();};
  await open();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Shooter',exact:true}).click();
  const options=page.getByRole('group',{name:'Target area',exact:true});
  await options.getByRole('button',{name:'Six-zone challenge',exact:true}).click();
  expect(await options.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.panel footer .big').click();
  const tour=page.locator('.target-tour-progress'),aim=page.locator('.target-drill-aim');
  await expect(tour).toContainText('0/6');await expect(aim).toContainText('low left');
  // Keep the real next/retry action and each result/UI assertion, but do
  // consecutive synchronous controller actions in one browser round trip.
  // The failing CI trace reached all six zones and timed out on the last
  // record check after spending several seconds per separate evaluate call.
  const finish=async(crossing:Vec2,outcome:'goal'|'saved'='goal',proceed:'next'|'retry'|null=null)=>page.evaluate(({crossing,outcome,proceed})=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    if(proceed==='next')c.practiceNext();else if(proceed==='retry')c.practiceRetry();
    const s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome=outcome;s.result.crossing=crossing;c.onResult();
    const g=store.getState();return {tour:g.hud.targetTour,zone:g.hud.targetDrill?.zone,records:g.records.length};
  },{crossing,outcome,proceed});
  expect(await finish({x:2.5,y:2})).toEqual({tour:{index:0,cleared:false},zone:0,records:0});
  await expect(tour).toContainText('0/6');
  await page.locator('.drill-controls button').filter({hasText:/^Next$/}).click();
  await expect(aim).toContainText('low left');
  expect(await finish({x:-2.5,y:.6},'saved')).toMatchObject({tour:{index:0,cleared:false}});
  expect(await finish({x:-2.5,y:.6},'goal','next')).toMatchObject({tour:{index:0,cleared:true}});
  await expect(tour).toContainText('1/6');
  expect(await finish({x:-2.5,y:.6},'goal','retry')).toMatchObject({tour:{index:0,cleared:true}});
  await expect(tour).toContainText('1/6');
  const course=[{zone:5,xy:{x:2.5,y:2}},{zone:2,xy:{x:2.5,y:.6}},{zone:3,xy:{x:-2.5,y:2}},{zone:1,xy:{x:0,y:.6}},{zone:4,xy:{x:0,y:2}}];
  for(let i=0;i<course.length;i++){
    expect(await finish(course[i]!.xy,'goal','next')).toEqual({tour:{index:i+1,cleared:true},zone:course[i]!.zone,records:0});
    await expect(tour).toContainText(`${i+2}/6`);
  }
  await expect(page.locator('.target-tour-complete')).toHaveText('All six zones cleared!');
  await page.locator('.drill-controls button').filter({hasText:/^Play again$/}).click();
  await expect(tour).toContainText('0/6');await expect(aim).toContainText('low left');
  await expect(page.locator('.practice-progress')).toContainText('Target hits 0/0');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await page.reload();await page.waitForSelector('.title');await open();
  await expect(options.getByRole('button',{name:'Six-zone challenge',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'}));
  await expect(page.locator('.target-tour-progress')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(0);
});
