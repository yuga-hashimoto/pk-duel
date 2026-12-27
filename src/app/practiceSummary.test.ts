import {expect,it,vi} from 'vitest';
import type {Scenario} from './scenarios';
import {createPracticeSummary,practiceObjectiveKey} from './practiceSummary';
import {GameController} from './controller';
import {useGame} from './store';

const scenario:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{feintRate:0},manualRecord:true,releaseDrill:true};
it('summarizes only completed attempts and copies the actual session settings',()=>{
  expect(createPracticeSummary(scenario,{attempts:0,successes:0,best:0,streak:0},null)).toBeNull();
  const progress={attempts:4,successes:2,best:2,streak:1};
  const s=createPracticeSummary(scenario,progress,null)!;
  expect(s).toMatchObject({scenario:{releaseDrill:true,difficulty:'pro',scale:.75},progress});
  expect(practiceObjectiveKey(s.scenario)).toBe('releaseWithin');
  progress.attempts=99;expect(s.progress.attempts).toBe(4);
  expect(s.scenario).not.toBe(scenario);
});
it('distinguishes real drill objectives rather than every outcome as a goal',()=>{
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,targetZone:3})).toBe('targetDrillHits');
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,human:'keeper',view:'keeper',readDrill:true})).toBe('readDrillHits');
  expect(practiceObjectiveKey({...scenario,releaseDrill:false,human:'keeper',view:'keeper',readDrill:false})).toBe('saves');
});
it('can finish only a session with a completed practice kick, and never records a new scored match',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const quit=vi.fn(()=>useGame.getState().set({screen:'title',paused:false}));
  const flow={kind:'practice',s:scenario,progress:{attempts:2,successes:1,best:1,streak:0},tour:null};
  Object.assign(c,{quit,flow});
  const records=useGame.getState().records,settings=useGame.getState().settings;
  useGame.getState().set({screen:'play',paused:true,practiceSummary:null});
  expect(c.canFinishPractice).toBe(true);c.finishPractice();
  expect(quit).toHaveBeenCalledTimes(1);
  expect(useGame.getState()).toMatchObject({screen:'practiceSummary',paused:false,records,settings,practiceSummary:{progress:flow.progress}});
  for(const f of [{kind:'practice',s:scenario,progress:{attempts:0,successes:0,best:0,streak:0},tour:null},{kind:'match'},{kind:'duel'},null]){
    Object.assign(c,{flow:f});expect(c.canFinishPractice).toBe(false);c.finishPractice();expect(quit).toHaveBeenCalledTimes(1);
  }
});
