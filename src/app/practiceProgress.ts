import type {Outcome,Role,RunUp,Technique} from '../core/types';
import {TECHNIQUE_ORDER} from '../core/kick';
import type {TargetZone} from '../core/targetDrill';
import type {KickOptions,ReasonCode} from '../core/session';
import type {ReleaseGrade} from '../core/releaseReport';
import type {ReadVerdict} from '../core/readDrill';
import type {BaitDrillVerdict} from '../core/baitDrill';
import type {Key} from '../i18n';
/** Session-only training counters, never persisted or used for rewards. */
export interface PracticeProgress {
  attempts: number;
  successes: number;
  streak: number;
  best: number;
}
export const emptyPractice = (): PracticeProgress => ({ attempts: 0, successes: 0, streak: 0, best: 0 });
export function practiceAttempt(p: PracticeProgress, success: boolean): PracticeProgress {
  const streak = success ? p.streak + 1 : 0;
  return { attempts: p.attempts + 1, successes: p.successes + Number(success), streak, best: Math.max(p.best, streak) };
}

/** Signed objective streak at the current pace. Neutral results (e.g. a
 * keeper's opponent hits the post) do not imply a skill failure. */
export function practicePaceStreak(previous:number,outcome:'success'|'failure'|'neutral'):number{
  return outcome==='success'?Math.max(0,previous)+1:outcome==='failure'?Math.min(0,previous)-1:0;
}
/** Offer, never force, a pace change after three actual successes or misses. */
export function nextPracticeSpeed(scale: number, streak: number): .5 | .75 | 1 | null {
  if(streak>=3)return scale===.5?.75:scale===.75?1:null;
  if(streak<=-3)return scale===1?.75:scale===.75?.5:null;
  return null;
}

export interface KeeperOutcomeCounts {saves:number;goals:number;offTarget:number}
export interface PaceProgress {scale:number;attempts:number;successes:number;reactionSamples?:number;reactionTotalMs?:number;bestReactionMs?:number;keeperOutcomes?:KeeperOutcomeCounts}
/** Counts separately at the pace used for the completed kick, with immutable snapshots.
 * Missing reactions never become zero or enter the average. */
export function paceAttempt(rows:readonly PaceProgress[],scale:number,success:boolean,reactionMs?:number|null,keeperOutcome?:Outcome):PaceProgress[]{
  const prior=rows.find(r=>r.scale===scale),row:PaceProgress={...prior,scale,attempts:(prior?.attempts??0)+1,successes:(prior?.successes??0)+Number(success)};
  if(typeof reactionMs==='number'&&Number.isFinite(reactionMs)&&reactionMs>0){
    row.reactionSamples=(prior?.reactionSamples??0)+1;
    row.reactionTotalMs=(prior?.reactionTotalMs??0)+reactionMs;
    row.bestReactionMs=Math.min(prior?.bestReactionMs??Infinity,reactionMs);
  }
  if(keeperOutcome!==undefined){
    const outcome:KeeperOutcomeCounts={...(prior?.keeperOutcomes??{saves:0,goals:0,offTarget:0})};
    if(keeperOutcome==='saved')outcome.saves++;
    else if(keeperOutcome==='goal')outcome.goals++;
    else outcome.offTarget++;
    row.keeperOutcomes=outcome;
  }
  return prior?rows.map(r=>r===prior?row:r):[...rows,row];
}

/** Full-session outcome totals, independent of the capped recent-attempt list.
 * Do not show an incomplete denominator for an untracked or mixed-role summary. */
export function practiceKeeperOutcomes(rows:readonly PaceProgress[]):KeeperOutcomeCounts|null{
  if(!rows.length)return null;
  const total={saves:0,goals:0,offTarget:0};
  for(const row of rows){
    const o=row.keeperOutcomes;
    if(!o||o.saves+o.goals+o.offTarget!==row.attempts)return null;
    total.saves+=o.saves;total.goals+=o.goals;total.offTarget+=o.offTarget;
  }
  return total;
}

export interface RunUpProgress {runUp:RunUp;scale:number;attempts:number;successes:number}
/** Keep the actual difficulty in time separate, even after changing pace. */
export function runUpAttempt(rows:readonly RunUpProgress[],runUp:RunUp,scale:number,achieved:boolean):RunUpProgress[]{
  const prior=rows.find(r=>r.runUp===runUp&&r.scale===scale);
  const row={runUp,scale,attempts:(prior?.attempts??0)+1,successes:(prior?.successes??0)+Number(achieved)};
  return prior?rows.map(r=>r===prior?row:r):[...rows,row];
}

export interface OpponentProgress {opponentId:string;scale:number;attempts:number;successes:number}
export function opponentAttempt(rows:readonly OpponentProgress[],opponentId:string,scale:number,achieved:boolean):OpponentProgress[]{
  const prior=rows.find(r=>r.opponentId===opponentId&&r.scale===scale);
  const row={opponentId,scale,attempts:(prior?.attempts??0)+1,successes:(prior?.successes??0)+Number(achieved)};
  return prior?rows.map(r=>r===prior?row:r):[...rows,row];
}

/** Actual completed objective results, never persistent or part of match rewards. */
export type PracticeFailure={kind:'label';key:Key}|{kind:'reason';key:ReasonCode};
export type PracticeRetrySetup=Omit<KickOptions,'world'>;
export function clonePracticeSetup(setup:PracticeRetrySetup):PracticeRetrySetup{
  return typeof structuredClone==='function'?structuredClone(setup):JSON.parse(JSON.stringify(setup)) as PracticeRetrySetup;
}
/** Capture only immutable plain simulation data, never the live physics world. */
export function capturePracticeSetup(options:KickOptions):PracticeRetrySetup{
  const {world,...setup}=options;void world;
  return clonePracticeSetup(setup);
}
export interface PracticeResult {attempt:number;achieved:boolean;outcome:Outcome;scale:number;failure?:PracticeFailure;reactionMs?:number|null;releaseBeforeMs?:number|null;speedKmh?:number;opponentId?:string;runUp?:RunUp;retrySetup?:PracticeRetrySetup;retryTargetZone?:TargetZone;playedTechnique?:Technique|null;signatureUsed?:boolean}
/** The fallback strike after an absent release is not an attempted Inside kick.
 * Capture only the actual accepted technique and the frozen player's signature. */
export function practiceKickTechnique(technique:Technique|undefined,accepted:boolean,signature:Technique|null):Pick<PracticeResult,'playedTechnique'|'signatureUsed'>{
  if(!accepted)return {playedTechnique:null,signatureUsed:false};
  return technique?{playedTechnique:technique,signatureUsed:technique===signature}:{};
}
export interface TrialTechniqueResult {technique:Technique|null;signature:boolean;goals:number;attempts:number}
/** The card trial is short enough to show the complete set. Never extrapolate
 * from a capped recent window or records without accepted-release data. */
export function trialTechniqueBreakdown(rows:readonly PracticeResult[],attempts:number):TrialTechniqueResult[]{
  if(!attempts||rows.length!==attempts||rows.some((r,i)=>r.attempt!==i+1||r.playedTechnique===undefined||r.signatureUsed===undefined))return [];
  const result:TrialTechniqueResult[]=[];
  for(const r of rows){
    const technique=r.playedTechnique??null,signature=technique!==null&&r.signatureUsed===true;
    let row=result.find(x=>x.technique===technique&&x.signature===signature);
    if(!row){row={technique,signature,goals:0,attempts:0};result.push(row);}
    row.attempts++;row.goals+=Number(r.outcome==='goal');
  }
  const order=(k:Technique|null)=>k===null?TECHNIQUE_ORDER.length:TECHNIQUE_ORDER.indexOf(k);
  return result.sort((a,b)=>Number(b.signature)-Number(a.signature)||order(a.technique)-order(b.technique));
}
export const RECENT_PRACTICE_LIMIT=20;
export function appendPracticeResult(rows:readonly PracticeResult[],row:PracticeResult):PracticeResult[]{
  return [...rows.slice(-(RECENT_PRACTICE_LIMIT-1)),{...row,...(row.failure?{failure:{...row.failure}}:{})}];
}

/** A failed drill objective is not necessarily a failed goal/save. Keep the actual verdict. */
export function practiceFailure(p:{achieved:boolean;role:Role;outcome:Outcome;reason:ReasonCode|null;release?:ReleaseGrade;read?:ReadVerdict;bait?:BaitDrillVerdict;target?:boolean}):PracticeFailure|null{
  if(p.achieved)return null;
  const label=(key:Key):PracticeFailure=>({kind:'label',key});
  if(p.release)return p.release==='early'?label('early'):p.release==='late'?label('releasePenalty'):p.release==='none'?label('releaseNoInput'):null;
  if(p.read)return p.read==='wrong'?label('readDrillWrong'):p.read==='late'?label('readDrillLate'):p.read==='noCommit'?label('readDrillNoCommit'):null;
  if(p.bait)return p.bait==='noFeint'?label('rvNoInput'):p.bait==='plan'?label('rvFeintPlan'):p.bait==='punish'?label('rvFeintPunish'):null;
  if(p.target)return label('targetDrillMiss');
  if(p.role==='keeper'&&p.outcome!=='goal')return null;
  return p.reason?{kind:'reason',key:p.reason}:null;
}
/** Repeated feedback only; ties favour the most recent, never call an isolated miss a weakness. */
export function commonPracticeFailure(rows:readonly PracticeResult[]):{failure:PracticeFailure;count:number}|null{
  const groups=new Map<string,{failure:PracticeFailure;count:number;last:number}>();
  for(const row of rows){
    if(row.achieved||!row.failure)continue;
    const id=`${row.failure.kind}:${row.failure.key}`;
    groups.set(id,{failure:row.failure,count:(groups.get(id)?.count??0)+1,last:row.attempt});
  }
  const top=[...groups.values()].filter(x=>x.count>=2).sort((a,b)=>b.count-a.count||b.last-a.last)[0];
  return top?{failure:top.failure,count:top.count}:null;
}
