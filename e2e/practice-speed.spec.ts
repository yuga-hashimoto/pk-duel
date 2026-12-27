import { expect,test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { Scenario } from '../src/app/scenarios';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface Pk {
  controller: Pick<GameController,'saveSettings'|'startPractice'|'practiceNext'|'practiceAdvanceSpeed'|'quit'> & {sim:KickSim;onResult():void};
  store:typeof useGame;
}
test('practice speed advances only with three objective hits at each pace and preserves the drill and session history',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&seed=7&quality=low');await page.waitForSelector('.title');
  const scenario:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{},scale:.5,marks:'keeper',gaze:false,choose:true,targetZone:4};
  const initial=await page.evaluate(s=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice(s);
    return store.getState().settings.practice;
  },scenario);
  const progress=page.locator('.practice-progress'),advance=page.locator('.practice-advance');
  const finish=(hit:boolean)=>page.evaluate(hit=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome='goal';s.result.crossing=hit?{x:0,y:2}:{x:-2,y:1};
    c.onResult();
    return store.getState().hud.practicePace;
  },hit);
  const next=()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  await expect(progress).toContainText('Speed 50%');
  // Advancing before a result and before qualifying cannot alter the pace.
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceAdvanceSpeed());
  await expect(progress).toContainText('Speed 50%');
  expect(await finish(true)).toEqual({current:.5,next:null});await next();
  expect(await finish(false)).toEqual({current:.5,next:null});await next();
  for(let i=0;i<3;i++){
    expect(await finish(true)).toEqual({current:.5,next:i===2?.75:null});
    if(i!==2)await next();
  }
  await expect(advance).toContainText('50% → 75%');
  await advance.click();
  await expect(progress).toContainText('Speed 75%');
  await expect(progress).toContainText('Target hits 4/5');
  await expect(page.locator('.target-drill-aim')).toContainText('high centre');
  await expect(advance).toHaveCount(0);
  for(let i=0;i<3;i++){
    expect(await finish(true)).toEqual({current:.75,next:i===2?1:null});
    if(i!==2)await next();
  }
  await advance.click();
  await expect(progress).toContainText('Speed 100%');
  await expect(progress).toContainText('Target hits 7/8');
  expect(await finish(true)).toEqual({current:1,next:null});
  await expect(advance).toHaveCount(0);
  expect(await page.evaluate(()=>{
    const {store}=window.__pk as unknown as Pk;
    return {records:store.getState().records.length,practice:store.getState().settings.practice};
  })).toEqual({records:0,practice:initial});
  expect(await progress.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
});

test('keeper drill offers a voluntary slower pace after conceded goals, not after opponent misses',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&seed=17&quality=low');await page.waitForSelector('.title');
  const scenario:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{},scale:1,marks:'shooter',gaze:false};
  const prior=await page.evaluate(s=>{
    const {controller:c,store}=window.__pk as unknown as Pk;c.saveSettings({language:'en',tutorialDone:true});c.startPractice(s);return store.getState().settings.practice;
  },scenario);
  const finish=(outcome:'miss'|'post'|'goal')=>page.evaluate(outcome=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');s.result.outcome=outcome;c.onResult();
    return store.getState().hud.practicePace;
  },outcome);
  const next=()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  for(const outcome of ['miss','post','miss'] as const){expect(await finish(outcome)).toEqual({current:1,next:null});await next();}
  for(let i=0;i<3;i++){
    expect(await finish('goal')).toEqual({current:1,next:i===2?.75:null});
    if(i!==2)await next();
  }
  const slower=page.locator('.practice-advance');await expect(slower).toContainText('100% → 75%');
  await slower.click();
  await expect(page.locator('.practice-pace')).toContainText('75%');
  await expect(page.locator('.practice-progress')).toContainText('Saves 0/6');
  expect(await page.evaluate(()=>{const s=(window.__pk as unknown as Pk).store.getState();return {records:s.records.length,practice:s.settings.practice};})).toEqual({records:0,practice:prior});
});
