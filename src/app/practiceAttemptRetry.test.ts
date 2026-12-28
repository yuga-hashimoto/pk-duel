import {expect,it,vi} from 'vitest';
import {capturePracticeSetup} from './practiceProgress';
import {createPracticeSummary,retryPracticeScenario} from './practiceSummary';
import {GameController} from './controller';
import {useGame} from './store';
import {DIFFICULTIES} from '../core/difficulty';
import {goalieProfile,takerProfile} from '../core/cards';
import {habits} from '../core/stats';
import type {KickOptions} from '../core/session';
import type {PkWorld} from '../core/world';
import type {Scenario} from './scenarios';

const setup:KickOptions={world:{} as PkWorld,cfg:{...DIFFICULTIES.pro,speed:[20,23]},seed:137,habits:habits([]),pressure:0,shooter:takerProfile('aoi'),keeper:goalieProfile('silva'),human:'keeper',playerFoot:'left',technique:'curl',cpuRunUp:'hop'};
const scenario:Scenario={human:'keeper',view:'keeper',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'shooter',gaze:false,mixedOpponent:true,mixedRunUp:true,manualRecord:true,limit:5,readDrill:true};
const summary=()=>createPracticeSummary(scenario,{attempts:2,successes:0,best:0,streak:0},null,[],undefined,[
  {attempt:1,achieved:false,outcome:'goal',scale:.5,retrySetup:capturePracticeSetup(setup)},
  {attempt:2,achieved:false,outcome:'goal',scale:1,retrySetup:capturePracticeSetup({...setup,seed:200,cpuRunUp:'stop'})}
])!;

it('captures only plain data from the exact played setup, not the live physics world',()=>{
  const opt={...setup,cfg:{...setup.cfg},shooter:{...setup.shooter}};
  const snap=capturePracticeSetup(opt);
  expect(snap).not.toHaveProperty('world');
  expect(snap).toMatchObject({seed:137,playerFoot:'left',cpuRunUp:'hop',technique:'curl',cfg:{speed:[20,23]}});
  opt.cfg.tell=42;opt.shooter.accuracy=0;
  expect(snap.cfg.tell).not.toBe(42);expect(snap.shooter.accuracy).not.toBe(0);
});

it('isolates the selected historical attempt at its actual pace and seed without fixed records',()=>{
  const s=summary(),r=retryPracticeScenario(s,1)!;
  expect(r.setup.seed).toBe(137);
  expect(r.scenario).toMatchObject({human:'keeper',scale:.5,keeper:'silva',readDrill:true,returnToPracticeSummary:true,replaySetup:{cpuRunUp:'hop',technique:'curl',playerFoot:'left'}});
  expect(r.scenario.replaySetup).not.toHaveProperty('seed');
  expect(r.scenario.mixedOpponent).toBeUndefined();expect(r.scenario.mixedRunUp).toBeUndefined();expect(r.scenario.manualRecord).toBeUndefined();expect(r.scenario.limit).toBeUndefined();
  expect(retryPracticeScenario(s,99)).toBeNull();
  expect(s.scenario.mixedRunUp).toBe(true);
});

it('preserves the entire previous summary and returns to it without changing history',()=>{
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn(),quit=vi.fn(()=>{Object.assign(c,{flow:null,reviewedPracticeSummary:null,reviewedMatch:null});useGame.getState().set({screen:'title'});});
  const s=summary(),world={} as PkWorld;
  Object.assign(c,{world,startPractice,quit});
  useGame.getState().set({screen:'practiceSummary',practiceSummary:s});
  const records=useGame.getState().records,settings=useGame.getState().settings;
  c.practiceFromSummary(1);
  expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({returnToPracticeSummary:true,scale:.5}),expect.objectContaining({seed:137,world,cpuRunUp:'hop'}));
  Object.assign(c,{flow:{kind:'practice',s:startPractice.mock.calls[0]![0]}});
  useGame.getState().set({screen:'play',practiceSummary:null});
  expect(c.canReturnToPracticeSummary).toBe(true);c.returnToPracticeSummary();
  expect(quit).toHaveBeenCalledOnce();expect(useGame.getState()).toMatchObject({screen:'practiceSummary',practiceSummary:s,records,settings});
  expect(c.canReturnToPracticeSummary).toBe(false);
});


it('restores the historical target from a six-zone tour instead of the final active zone',()=>{
  const tour:Scenario={...scenario,human:'shooter',view:'shooter',targetTour:true,targetZone:5};
  const s=createPracticeSummary(tour,{attempts:1,successes:1,best:1,streak:1},null,[],undefined,[{
    attempt:1,achieved:true,outcome:'goal',scale:.75,retryTargetZone:2,retrySetup:capturePracticeSetup({...setup,human:'shooter'})}])!;
  const retry=retryPracticeScenario(s,1)!;
  expect(retry.scenario.targetZone).toBe(2);expect(retry.scenario.targetTour).toBeUndefined();
  expect(retry.scenario.manualRecord).toBeUndefined();
});

it('retains a cloned Lv1 preview label, five-kick limit and return to the source summary on retry',()=>{
  const base=summary();
  const original={...base,scenario:{...base.scenario,manualRecord:undefined,trialCard:{id:'silva',level:1,preview:true as const}}};
  const r=retryPracticeScenario(original,1)!;
  expect(r.scenario).toMatchObject({trialCard:{id:'silva',level:1,preview:true},limit:5,returnToPracticeSummary:true});
  expect(r.scenario.trialCard).not.toBe(original.scenario.trialCard);
  expect(r.scenario.manualRecord).toBeUndefined();
  const c=Object.create(GameController.prototype) as GameController;
  Object.assign(c,{flow:{kind:'practice',s:r.scenario},reviewedPracticeSummary:original});
  useGame.getState().set({screen:'play'});
  expect(c.canReturnToPracticeSummary).toBe(true);
  expect(c.canReturnToTeam).toBe(false);
  const owned=retryPracticeScenario({...original,scenario:{...original.scenario,trialCard:{id:'silva',level:3}}},1)!;
  expect(owned.scenario.trialCard).toBeUndefined();
  expect(owned.scenario.limit).toBeUndefined();
});

it('retains the MAX preview label and isolated five-kick budget when retrying a recorded attempt',()=>{
  const base=summary(),original={...base,scenario:{...base.scenario,manualRecord:undefined,trialCard:{id:'silva',level:10,maxPreview:true as const}}};
  const r=retryPracticeScenario(original,1)!;
  expect(r.scenario).toMatchObject({trialCard:{id:'silva',level:10,maxPreview:true},limit:5,returnToPracticeSummary:true});
  expect(r.scenario.manualRecord).toBeUndefined();
});
