import type {TargetTour} from '../core/targetTour';
import type {Key} from '../i18n';
import {cardOf,membersOf,type Squad} from '../core/cards';
import type {RunUp} from '../core/types';
import type {Scenario} from './scenarios';
import {clonePracticeSetup,commonPracticeFailure,type PaceProgress,type PracticeProgress,type PracticeResult,type RunUpProgress,type OpponentProgress,type PracticeRetrySetup,type PracticeFailure} from './practiceProgress';

export interface SetComparison {key:string|null;eligible:boolean}
export interface SetReference {key:string;attempts:number;successes:number}
export interface PracticeSessionSummary {scenario:Scenario;progress:PracticeProgress;tour:TargetTour|null;byPace:readonly PaceProgress[];byRunUp:readonly RunUpProgress[];byOpponent:readonly OpponentProgress[];recentResults:readonly PracticeResult[];recordImproved?:true;reference?:SetReference;previous?:SetReference}

/** Only full, fresh, single-condition manual sets are comparable. Reuse the
 * same key as personal records to include actual players, pace, aim and aids. */
export function beginSetComparison(s:Scenario):SetComparison|null {
  return s.manualRecord&&s.limit&&!s.targetTour?{key:null,eligible:true}:null;
}
export function observeSetComparison(track:SetComparison,key:string|null,repeated:boolean):SetComparison {
  return {key,eligible:track.eligible&&key!==null&&!repeated&&(track.key===null||track.key===key)};
}

/** Freeze a completed session's counters and final settings before leaving the pitch.
 * An unfinished kick is never added here. */
export function createPracticeSummary(scenario:Scenario,progress:PracticeProgress,tour:TargetTour|null,byPace:readonly PaceProgress[]=[],comparison?:{track:SetComparison|null;prior?:SetReference},recentResults:readonly PracticeResult[]=[],recordImproved=false,byRunUp:readonly RunUpProgress[]=[],byOpponent:readonly OpponentProgress[]=[]):PracticeSessionSummary|null{
  if(!scenario.human||progress.attempts<=0)return null;
  const track=comparison?.track,prior=comparison?.prior;
  const reference=scenario.manualRecord&&!tour&&scenario.limit===progress.attempts&&track?.eligible&&track.key
    ?{key:track.key,attempts:progress.attempts,successes:progress.successes}:undefined;
  const previous=reference&&prior&&prior.key===reference.key&&prior.attempts===reference.attempts?{...prior}:undefined;
  return {...(recordImproved&&scenario.manualRecord?{recordImproved:true as const}:{}),...(reference?{reference}:{}),...(previous?{previous}:{}),scenario:{...scenario,...(scenario.trialCard?{trialCard:{...scenario.trialCard}}:{}),patch:{...scenario.patch},...(scenario.seeds?{seeds:[...scenario.seeds]}:{})},progress:{...progress},tour:tour?{...tour}:null,byPace:byPace.map(row=>({...row,...(row.keeperOutcomes?{keeperOutcomes:{...row.keeperOutcomes}}:{})})),byRunUp:byRunUp.map(row=>({...row})),byOpponent:byOpponent.map(row=>({...row})),recentResults:recentResults.map(row=>({...row,...(row.failure?{failure:{...row.failure}}:{}),...(row.retrySetup?{retrySetup:clonePracticeSetup(row.retrySetup)}:{})}))};
}

/** Isolate an observed approach at its actual played pace without silently
 * overwriting the user's mixed drill preset or starting a fixed-record set. */
export function focusedRunUpScenario(summary:PracticeSessionSummary,runUp:RunUp,scale:number):Scenario|null{
  const s=summary.scenario;
  if(s.human!=='keeper'||!s.mixedRunUp||!summary.byRunUp.some(r=>r.runUp===runUp&&r.scale===scale&&r.attempts>0))return null;
  const next:Scenario={...s,patch:{...s.patch},scale,cpuRunUp:runUp};
  delete next.mixedRunUp;delete next.manualRecord;
  return next;
}

/** Isolate one already-faced eligible rival at its actual played pace. A
 * mixed-run-up drill stays mixed; no new fixed personal record is created. */
export function focusedOpponentScenario(summary:PracticeSessionSummary,opponentId:string,scale:number,squad:Squad):Scenario|null{
  const s=summary.scenario,human=s.human,rival=cardOf(opponentId);
  if(!human||!s.mixedOpponent||!rival||rival.kind!==(human==='keeper'?'taker':'keeper')||membersOf(squad).includes(opponentId)
      ||!summary.byOpponent.some(r=>r.opponentId===opponentId&&r.scale===scale&&r.attempts>0))return null;
  const next:Scenario={...s,patch:{...s.patch},scale,shooter:human==='keeper'?opponentId:squad.takers[0]!,keeper:human==='shooter'?opponentId:squad.keeper};
  delete next.mixedOpponent;delete next.manualRecord;
  return next;
}

/** Revisit the actual completed attempt rather than the last session setup.
 * The first seed is exact; later kicks use fresh seeds under the captured CPU
 * conditions. The player must still perform their own input. */
export function retryPracticeScenario(summary:PracticeSessionSummary,attempt:number):{scenario:Scenario;setup:PracticeRetrySetup}|null{
  const row=summary.recentResults.find(r=>r.attempt===attempt);
  if(!row?.retrySetup)return null;
  const setup=clonePracticeSetup(row.retrySetup),human=setup.human;
  if((human!=='keeper'&&human!=='shooter')||human!==summary.scenario.human)return null;
  const {seed,...replaySetup}=setup;void seed;
  const scenario:Scenario={...summary.scenario,human,view:human,shooter:setup.shooter.id,keeper:setup.keeper.id,
    scale:row.scale,patch:{...summary.scenario.patch},replaySetup,returnToPracticeSummary:true};
  delete scenario.manualRecord;delete scenario.mixedOpponent;delete scenario.mixedRunUp;
  delete scenario.targetTour;delete scenario.limit;delete scenario.seeds;
  delete scenario.returnToResult;delete scenario.returnToSetup;delete scenario.returnToStats;
  if(summary.scenario.trialCard?.preview||summary.scenario.trialCard?.maxPreview){
    // A historical preview remains a temporary Lv1 or MAX loan, not an acquired level.
    scenario.trialCard={...summary.scenario.trialCard};scenario.limit=5;
  }else delete scenario.trialCard;
  if(row.retryTargetZone!==undefined)scenario.targetZone=row.retryTargetZone;
  else delete scenario.targetZone;
  return {scenario,setup};
}

/** Recommend a distinct, measurable lesson only from repeated recorded
 * feedback at the current pace. Unexplained or off-target CPU attempts
 * must never be turned into a diagnosed skill problem. */
export function recommendPracticeFollowUp(summary:PracticeSessionSummary):{scenario:Scenario;objective:Key;feedback:PracticeFailure;count:number}|null{
  const s=summary.scenario;
  if(!s.human||s.replaySetup||s.trialCard)return null;
  const focus=commonPracticeFailure(summary.recentResults.filter(r=>r.scale===s.scale));
  if(!focus||focus.failure.kind!=='reason')return null;
  const timing=s.human==='shooter'&&!s.releaseDrill&&['releasedEarly','releasedLate','noRelease'].includes(focus.failure.key);
  const read=s.human==='keeper'&&!s.readDrill&&['divedEarly','fooled','wrongWay','tooLate','stayed'].includes(focus.failure.key);
  if(!timing&&!read)return null;
  const scenario:Scenario={...s,patch:{...s.patch}};
  delete scenario.manualRecord;delete scenario.targetTour;delete scenario.targetZone;delete scenario.keeperZone;
  delete scenario.releaseDrill;delete scenario.baitDrill;delete scenario.readDrill;
  if(timing){scenario.releaseDrill=true;scenario.choose=true;}
  else {scenario.readDrill=true;scenario.marks='shooter';}
  return {scenario,objective:timing?'releaseReportT':'readDrillT',feedback:focus.failure,count:focus.count};
}

/** The success count is the selected training objective, not always a goal or save. */
export function practiceObjectiveKey(s:Scenario):Key{
  if(s.human==='shooter'&&s.releaseDrill)return 'releaseWithin';
  if(s.human==='keeper'&&s.baitDrill)return 'rvFeintBaited';
  if(s.human==='keeper'&&s.readDrill)return 'readDrillHits';
  if(s.human==='shooter'&&(s.targetTour||s.targetZone!==undefined))return 'targetDrillHits';
  return s.view==='keeper'?'saves':'goals';
}
