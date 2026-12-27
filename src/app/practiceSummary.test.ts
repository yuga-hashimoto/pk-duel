import {expect,it,vi} from 'vitest';
import type {Scenario} from './scenarios';
import {createPracticeSummary,practiceObjectiveKey,beginSetComparison,observeSetComparison,focusedRunUpScenario,focusedOpponentScenario,recommendPracticeFollowUp} from './practiceSummary';
import {GameController} from './controller';
import {appendPracticeResult,practiceFailure,commonPracticeFailure,runUpAttempt,opponentAttempt} from './practiceProgress';
import {STARTERS} from '../core/cards';
import {useGame} from './store';
import {beginTargetTour,nextTargetTour,recordTargetTour,targetTourDone,TARGET_TOUR_ORDER} from '../core/targetTour';

const scenario:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{feintRate:0},manualRecord:true,releaseDrill:true};
it('summarizes only completed attempts and copies the actual session settings',()=>{
  expect(createPracticeSummary(scenario,{attempts:0,successes:0,best:0,streak:0},null)).toBeNull();
  const progress={attempts:4,successes:2,best:2,streak:1};
  const pace=[{scale:.5,attempts:3,successes:2},{scale:.75,attempts:1,successes:0}];
  const s=createPracticeSummary(scenario,progress,null,pace)!;
  expect(s.byPace).toEqual(pace);
  pace[0]!.attempts=99;expect(s.byPace[0]!.attempts).toBe(3);
  expect(s).toMatchObject({scenario:{releaseDrill:true,difficulty:'pro',scale:.75},progress});
  expect(practiceObjectiveKey(s.scenario)).toBe('releaseWithin');
  progress.attempts=99;expect(s.progress.attempts).toBe(4);
  expect(s.scenario).not.toBe(scenario);
});
it('distinguishes real drill objectives rather than every outcome as a goal',()=>{
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,targetZone:3})).toBe('targetDrillHits');
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,human:'keeper',view:'keeper',readDrill:true})).toBe('readDrillHits');
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,human:'keeper',view:'keeper',readDrill:false})).toBe('saves');
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,human:'keeper',view:'keeper',baitDrill:true})).toBe('rvFeintBaited');
});
it('can finish only a session with a completed practice kick, and never records a new scored match',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const quit=vi.fn(()=>useGame.getState().set({screen:'title',paused:false}));
  const flow={kind:'practice',s:scenario,progress:{attempts:2,successes:1,best:1,streak:0},tour:null,recordImproved:true,byPace:[{scale:.5,attempts:1,successes:1},{scale:.75,attempts:1,successes:0}]};
  Object.assign(c,{quit,flow});
  const records=useGame.getState().records,settings=useGame.getState().settings;
  useGame.getState().set({screen:'play',paused:true,practiceSummary:null});
  expect(c.canFinishPractice).toBe(true);c.finishPractice();
  expect(quit).toHaveBeenCalledTimes(1);
  expect(useGame.getState()).toMatchObject({screen:'practiceSummary',paused:false,records,settings,practiceSummary:{progress:flow.progress,byPace:flow.byPace,recordImproved:true}});
  for(const f of [{kind:'practice',s:scenario,progress:{attempts:0,successes:0,best:0,streak:0},tour:null},{kind:'match'},{kind:'duel'},null]){
    Object.assign(c,{flow:f});expect(c.canFinishPractice).toBe(false);c.finishPractice();expect(quit).toHaveBeenCalledTimes(1);
  }
});

it('clears actual pace counts when a completed target tour begins a fresh lap',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const nextKick=vi.fn();
  let done=beginTargetTour();
  for(let i=0;i<TARGET_TOUR_ORDER.length;i++){done=recordTargetTour(done,true);if(i<TARGET_TOUR_ORDER.length-1)done=nextTargetTour(done);}
  expect(targetTourDone(done)).toBe(true);
  const flow={kind:'practice',s:{...scenario,targetTour:true,targetZone:4},progress:{attempts:8,successes:6,streak:1,best:5},paceStreak:1,tour:done,recordImproved:true,byPace:[{scale:.75,attempts:8,successes:6}],recentResults:[{attempt:8,achieved:true,outcome:'goal',scale:.75}]};
  Object.assign(c,{nextKick,flow});
  c.practiceNext();
  expect(flow.byPace).toEqual([]);expect(flow.recentResults).toEqual([]);expect(flow.recordImproved).toBe(false);
  expect(flow.progress.attempts).toBe(0);expect(nextKick).toHaveBeenCalledTimes(1);
});

it('keeps the last result and replay available but prevents an extra kick after the limit',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const nextKick=vi.fn(),finishPractice=vi.fn();
  const f={kind:'practice',s:{...scenario,limit:5},progress:{attempts:5,successes:2,best:2,streak:1},tour:null,paceStreak:3};
  Object.assign(c,{flow:f,nextKick,finishPractice,stage:'after',practiceOptions:{}});
  useGame.getState().set({paused:false,graphicsLost:false});
  expect(c.practiceSetComplete).toBe(true);
  c.practiceRetry();c.practiceAdvanceSpeed();c.restart();
  expect(nextKick).not.toHaveBeenCalled();
  c.practiceNext();expect(finishPractice).toHaveBeenCalledTimes(1);
  f.progress.attempts=4;
  expect(c.practiceSetComplete).toBe(false);c.practiceNext();expect(nextKick).toHaveBeenCalledTimes(1);
});

it('compares complete fresh finite sets only with the same actual conditions',()=>{
  const s={...scenario,limit:5 as const},progress={attempts:5,successes:4,best:3,streak:1};
  const track=observeSetComparison(beginSetComparison(s)!,'same-key',false);
  const prior={key:'same-key',attempts:5,successes:2};
  const summary=createPracticeSummary(s,progress,null,[{scale:.75,attempts:5,successes:4}],{track,prior})!;
  expect(summary.reference).toEqual({key:'same-key',attempts:5,successes:4});
  expect(summary.previous).toEqual(prior);
  for(const invalid of [observeSetComparison(track,'changed-key',false),observeSetComparison(track,'same-key',true),observeSetComparison(track,null,false)]){
    const result=createPracticeSummary(s,progress,null,[],{track:invalid,prior})!;
    expect(result.reference).toBeUndefined();expect(result.previous).toBeUndefined();
  }
  expect(createPracticeSummary(s,{...progress,attempts:4},null,[],{track,prior})?.previous).toBeUndefined();
  expect(createPracticeSummary(s,progress,null,[],{track,prior:{...prior,key:'other'}})?.previous).toBeUndefined();
  expect(beginSetComparison({...s,targetTour:true})).toBeNull();
  expect(beginSetComparison({...s,manualRecord:undefined})).toBeNull();
});

it('keeps the last twenty completed objective results in order, bounded and independent of goal outcomes',()=>{
  let recent:import('./practiceProgress').PracticeResult[]=[];
  for(let n=1;n<=25;n++)recent=appendPracticeResult(recent,{attempt:n,achieved:n%2===0,outcome:n%2===0?'saved':'goal',scale:n<=10?.5:1});
  expect(recent).toHaveLength(20);expect(recent.map(r=>r.attempt)).toEqual(Array.from({length:20},(_,i)=>i+6));
  expect(recent[0]).toEqual({attempt:6,achieved:true,outcome:'saved',scale:.5});
  expect(recent[19]).toEqual({attempt:25,achieved:false,outcome:'goal',scale:1});
  const summary=createPracticeSummary(scenario,{attempts:25,successes:12,best:1,streak:0},null,[],undefined,recent)!;
  expect(summary.recentResults).toEqual(recent);
  recent[0]!.achieved=false;expect(summary.recentResults[0]!.achieved).toBe(true);
});

it('coaches the actual failed objective, never inventing a keeper error from an off-target CPU kick',()=>{
  const base={role:'keeper',outcome:'miss',reason:'theyMissed',achieved:false} as const;
  expect(practiceFailure(base)).toBeNull();
  expect(practiceFailure({...base,read:'wrong'})).toEqual({kind:'label',key:'readDrillWrong'});
  expect(practiceFailure({...base,read:'correct',achieved:true})).toBeNull();
  expect(practiceFailure({...base,bait:'plan'})).toEqual({kind:'label',key:'rvFeintPlan'});
  expect(practiceFailure({...base,role:'shooter',outcome:'goal',release:'late'})).toEqual({kind:'label',key:'releasePenalty'});
  expect(practiceFailure({...base,role:'shooter',outcome:'saved',release:'within',achieved:true})).toBeNull();
  expect(practiceFailure({...base,role:'shooter',target:true})).toEqual({kind:'label',key:'targetDrillMiss'});
  expect(practiceFailure({...base,outcome:'goal',reason:'wrongWay'})).toEqual({kind:'reason',key:'wrongWay'});
});
it('summarizes recurring recent misses and prefers the most recent on a tie, not an isolated error',()=>{
  const a={kind:'label',key:'readDrillWrong'} as const,b={kind:'label',key:'readDrillLate'} as const;
  const row=(attempt:number,failure:typeof a|typeof b)=>({attempt,achieved:false,outcome:'goal' as const,scale:1,failure});
  expect(commonPracticeFailure([row(1,a)])).toBeNull();
  expect(commonPracticeFailure([row(1,a),row(2,a),row(3,b),row(4,b)])).toEqual({failure:b,count:2});
  expect(commonPracticeFailure([row(1,a),row(2,a),{...row(3,a),achieved:true},row(4,b)])).toEqual({failure:a,count:2});
});

it('accepts a voluntary slower pace without changing the objective, opponent or completed history',()=>{
  const f={kind:'practice',s:{...scenario,scale:1},progress:{attempts:3,successes:0,best:0,streak:0},tour:null,paceStreak:-3};
  const nextKick=vi.fn(),c=Object.assign(Object.create(GameController.prototype) as object,{flow:f,stage:'after',retryPractice:true,nextKick}) as unknown as GameController;
  useGame.getState().set({paused:false});
  c.practiceAdvanceSpeed();
  expect(f.s).toEqual({...scenario,scale:.75});expect(f.progress.attempts).toBe(3);
  expect(f.paceStreak).toBe(0);expect(nextKick).toHaveBeenCalledOnce();
});


it('stores the full mixed-approach results by actual approach and pace, then isolates a chosen condition',()=>{
  const s:Scenario={...scenario,human:'keeper',view:'keeper',releaseDrill:undefined,readDrill:true,mixedRunUp:true,mixedOpponent:true,scale:1,limit:5};
  const rows=Array.from({length:25},(_,i)=>i).reduce((a,i)=>runUpAttempt(a,i%2?'hop':'stop',i<10?.5:1,i%3===0),[] as import('./practiceProgress').RunUpProgress[]);
  expect(rows.reduce((n,r)=>n+r.attempts,0)).toBe(25);
  expect(rows.find(r=>r.runUp==='hop'&&r.scale===.5)).toMatchObject({attempts:5,successes:2});
  const summary=createPracticeSummary(s,{attempts:25,successes:9,best:1,streak:0},null,[],undefined,[],false,rows)!;
  expect(summary.byRunUp).toEqual(rows);
  const chosen=focusedRunUpScenario(summary,'hop',.5)!;
  expect(chosen).toMatchObject({human:'keeper',cpuRunUp:'hop',mixedOpponent:true,readDrill:true,scale:.5,limit:5});
  expect(chosen.manualRecord).toBeUndefined();expect(chosen.mixedRunUp).toBeUndefined();
  expect(summary.scenario.mixedRunUp).toBe(true);
  expect(focusedRunUpScenario(summary,'long',.5)).toBeNull();
  expect(focusedRunUpScenario({...summary,scenario:{...s,human:'shooter'}},'hop',.5)).toBeNull();
  rows[0]!.attempts=99;expect(summary.byRunUp[0]!.attempts).not.toBe(99);
});


it('keeps mixed-opponent results per actual pace and starts only still-eligible rival drills',()=>{
  const s:Scenario={...scenario,human:'keeper',view:'keeper',releaseDrill:undefined,readDrill:true,mixedOpponent:true,mixedRunUp:true,scale:.75};
  const rows=Array.from({length:28},(_,i)=>i).reduce((a,i)=>opponentAttempt(a,i%2?'vega':'aoi',i<10?.5:1,i%3===0),[] as import('./practiceProgress').OpponentProgress[]);
  expect(rows.reduce((n,r)=>n+r.attempts,0)).toBe(28);
  expect(rows.find(r=>r.opponentId==='vega'&&r.scale===.5)).toMatchObject({attempts:5,successes:2});
  const summary=createPracticeSummary(s,{attempts:28,successes:10,best:1,streak:0},null,[],undefined,[],false,[],rows)!;
  const next=focusedOpponentScenario(summary,'vega',.5,STARTERS)!;
  expect(next).toMatchObject({human:'keeper',shooter:'vega',keeper:STARTERS.keeper,scale:.5,mixedRunUp:true,readDrill:true});
  expect(next.mixedOpponent).toBeUndefined();expect(next.manualRecord).toBeUndefined();
  expect(focusedOpponentScenario(summary,'vega',.5,{keeper:STARTERS.keeper,takers:['vega',...STARTERS.takers.slice(1)]})).toBeNull();
  expect(focusedOpponentScenario(summary,'vega',.75,STARTERS)).toBeNull();
  rows[0]!.attempts=100;expect(summary.byOpponent[0]!.attempts).not.toBe(100);
});


it('offers a skill-specific lesson only for repeated actual feedback at the same current pace',()=>{
  const s:Scenario={...scenario,releaseDrill:undefined,targetZone:5,scale:.75};
  const failure=(attempt:number,key:'releasedLate'|'tooCentral'|'fooled'|'theyMissed',scale:number=.75)=>({attempt,achieved:false,outcome:(key==='releasedLate'||key==='theyMissed'?'miss':key==='tooCentral'?'saved':'goal') as import('../core/types').Outcome,scale,failure:{kind:'reason' as const,key}});
  const make=(s:Scenario,rows:import('./practiceProgress').PracticeResult[])=>createPracticeSummary(s,{attempts:rows.length,successes:0,best:0,streak:0},null,[],undefined,rows)!;
  expect(recommendPracticeFollowUp(make(s,[failure(1,'releasedLate'),failure(2,'releasedLate',.5)]))).toBeNull();
  const timing=recommendPracticeFollowUp(make({...s,targetZone:undefined},[failure(1,'releasedLate'),failure(2,'releasedLate')]))!;
  expect(timing.objective).toBe('releaseReportT');expect(timing.scenario).toMatchObject({human:'shooter',releaseDrill:true,scale:.75});
  expect(timing.scenario.manualRecord).toBeUndefined();expect(timing.scenario.targetZone).toBeUndefined();
  const keeper={...s,human:'keeper' as const,view:'keeper' as const,targetZone:undefined,mixedRunUp:true as const};
  const read=recommendPracticeFollowUp(make(keeper,[failure(1,'fooled'),failure(2,'fooled')]))!;
  expect(read.objective).toBe('readDrillT');expect(read.scenario).toMatchObject({human:'keeper',readDrill:true,marks:'shooter',mixedRunUp:true,scale:.75});
  expect(recommendPracticeFollowUp(make({...keeper,readDrill:true},[failure(1,'fooled'),failure(2,'fooled')]))).toBeNull();
  expect(recommendPracticeFollowUp(make(keeper,[failure(1,'theyMissed'),failure(2,'theyMissed')]))).toBeNull();
  expect(recommendPracticeFollowUp(make(s,[failure(1,'tooCentral'),failure(2,'tooCentral')]))).toBeNull();
});
