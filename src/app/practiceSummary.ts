import type {TargetTour} from '../core/targetTour';
import type {Key} from '../i18n';
import type {Scenario} from './scenarios';
import type {PaceProgress,PracticeProgress} from './practiceProgress';

export interface PracticeSessionSummary {scenario:Scenario;progress:PracticeProgress;tour:TargetTour|null;byPace:readonly PaceProgress[]}

/** Freeze a completed session's counters and final settings before leaving the pitch.
 * An unfinished kick is never added here. */
export function createPracticeSummary(scenario:Scenario,progress:PracticeProgress,tour:TargetTour|null,byPace:readonly PaceProgress[]=[]):PracticeSessionSummary|null{
  if(!scenario.human||progress.attempts<=0)return null;
  return {scenario:{...scenario,patch:{...scenario.patch},...(scenario.seeds?{seeds:[...scenario.seeds]}:{})},progress:{...progress},tour:tour?{...tour}:null,byPace:byPace.map(row=>({...row}))};
}

/** The success count is the selected training objective, not always a goal or save. */
export function practiceObjectiveKey(s:Scenario):Key{
  if(s.human==='shooter'&&s.releaseDrill)return 'releaseWithin';
  if(s.human==='keeper'&&s.baitDrill)return 'rvFeintBaited';
  if(s.human==='keeper'&&s.readDrill)return 'readDrillHits';
  if(s.human==='shooter'&&(s.targetTour||s.targetZone!==undefined))return 'targetDrillHits';
  return s.view==='keeper'?'saves':'goals';
}
