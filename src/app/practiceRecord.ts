import type { Scenario } from './scenarios';
import type { Difficulty,Foot,Role,RunUp,Technique } from '../core/types';
import type { TargetZone } from '../core/targetDrill';
import {cardOf,membersOf,takerProfile,type Squad} from '../core/cards';
import {BAIT_TRAINING_PATCH} from '../core/baitDrill';
import { TARGET_TOUR_ORDER } from '../core/targetTour';

export type PracticeRecords = readonly {key:string;best:number}[];
const LIMIT=128, MAX_STREAK=9999;
function validKey(key:string):boolean {
  if(key.length>300)return false;
  try{
    const v:unknown=JSON.parse(key);
    if(!Array.isArray(v)||v.length!==14||JSON.stringify(v)!==key)return false;
    const [version,role,shooter,keeper,difficulty,speed,marks,gaze,feints,technique,runUp,objective,foot,aid]=v;
    return version===1&&(role==='shooter'||role==='keeper')&&
      typeof shooter==='string'&&shooter.length>0&&typeof keeper==='string'&&keeper.length>0&&
      ['beginner','amateur','pro','world','legend'].includes(difficulty)&&[.5,.75,1].includes(speed)&&
      [null,'shooter','keeper'].includes(marks)&&typeof gaze==='boolean'&&
      [null,0,1.5].includes(feints)&&[null,'inside','instep','curl','outside','knuckle','low','panenka'].includes(technique)&&
      [null,'normal','stop','hop','short','long'].includes(runUp)&&
      (role==='keeper'?(typeof objective==='boolean'||(objective==='bait'&&[0,1.5].includes(feints))):objective===null||objective==='tour'||objective==='timing'||(Number.isInteger(objective)&&objective>=0&&objective<=5))&&
      ['right','left'].includes(foot)&&['auto','on','off'].includes(aid);
  }catch{return false;}
}
const isTourKey=(key:string):boolean=>{
  try{return JSON.parse(key)[11]==='tour';}catch{return false;}
};
/** Only intentionally configured, fresh, single-objective drills are comparable. Version
 * the key so a future gameplay rules change can keep incompatible records separate. */
export function keyForPractice(s:Scenario,shooter:string,keeper:string,foot:Foot,aid:'auto'|'on'|'off'):string|null {
  if(!s.manualRecord||!s.human||s.targetTour||s.mixedOpponent||s.mixedRunUp||s.keeperZone!==undefined)return null;
  if(s.baitDrill&&(s.human!=='keeper'||s.readDrill||s.patch.bait!==BAIT_TRAINING_PATCH.bait||s.patch.punish!==BAIT_TRAINING_PATCH.punish||![0,1.5].includes(s.patch.feintRate??-1)||Object.keys(s.patch).some(k=>!['bait','punish','feintRate'].includes(k))))return null;
  return JSON.stringify([1,s.human,shooter,keeper,s.difficulty,s.scale,s.marks,s.gaze,s.patch.feintRate??null,
    s.human==='keeper'?(s.technique??null):null,s.human==='keeper'?(s.cpuRunUp??null):null,
    s.human==='keeper'?(s.baitDrill?'bait':!!s.readDrill):s.releaseDrill?'timing':s.targetZone??null,foot,aid]);
}
export function keyForTour(s:Scenario,shooter:string,keeper:string,foot:Foot,aid:'auto'|'on'|'off'):string|null {
  if(!s.manualRecord||s.human!=='shooter'||!s.targetTour||s.mixedOpponent||s.mixedRunUp||s.keeperZone!==undefined)return null;
  return JSON.stringify([1,'shooter',shooter,keeper,s.difficulty,s.scale,s.marks,s.gaze,s.patch.feintRate??null,null,null,'tour',foot,aid]);
}
export interface TourLap {key:string|null;eligible:boolean}
export const beginTourLap=():TourLap=>({key:null,eligible:true});
/** A lap remains comparable only if every kick is fresh, under the same conditions. */
export function trackTourKick(lap:TourLap,key:string|null,repeated:boolean):TourLap {
  return {key,eligible:lap.eligible&&key!==null&&!repeated&&(lap.key===null||lap.key===key)};
}
/** Call only on the first transition to a fully cleared tour. The lower score wins. */
export function recordTourBest(records:PracticeRecords,lap:TourLap,attempts:number):PracticeRecords {
  const {key,eligible}=lap;
  if(!eligible||!key||!validKey(key)||!isTourKey(key)||!Number.isSafeInteger(attempts)||attempts<TARGET_TOUR_ORDER.length||attempts>MAX_STREAK)return records;
  const old=practiceBest(records,key);
  if(old&&attempts>=old)return records;
  return [{key,best:attempts},...records.filter(r=>r.key!==key)].slice(0,LIMIT);
}
export function practiceBest(records:PracticeRecords,key:string|null):number {
  return key===null?0:records.find(r=>r.key===key)?.best??0;
}
/** Local-only bounded collection; never contributes to competitive records or rewards. */
export function sanitizePracticeRecords(raw:unknown):PracticeRecords {
  if(!Array.isArray(raw))return [];
  const result:{key:string;best:number}[]=[];
  for(const r of raw.slice(0, LIMIT*2)){
    if(!r||typeof r.key!=='string'||!validKey(r.key)||!Number.isSafeInteger(r.best)||r.best<1||r.best>MAX_STREAK)continue;
    const tour=isTourKey(r.key);if(tour&&r.best<TARGET_TOUR_ORDER.length)continue;
    const previous=result.find(x=>x.key===r.key);
    if(previous)previous.best=tour?Math.min(previous.best,r.best):Math.max(previous.best,r.best);
    else if(result.length<LIMIT)result.push({key:r.key,best:r.best});
  }
  return result;
}
export function practiceRecordAttempt(records:PracticeRecords,previous:string|null,streak:number,key:string|null,success:boolean):{records:PracticeRecords;streak:number} {
  if(key===null||!success||isTourKey(key))return {records,streak:0};
  const next=Math.min(MAX_STREAK,previous===key?streak+1:1);
  if(next<=practiceBest(records,key))return {records,streak:next};
  return {records:[{key,best:next},...records.filter(r=>r.key!==key)].slice(0,LIMIT),streak:next};
}

/** A readable local record, with all of the conditions encoded in its versioned key. */
export interface PracticeRecordDetails {
  key:string;best:number;role:Role;shooter:string;keeper:string;difficulty:Difficulty;
  speed:.5|.75|1;marks:'shooter'|'keeper'|null;gaze:boolean;feints:0|1.5|null;
  technique:Technique|null;runUp:RunUp|null;objective:boolean|TargetZone|'tour'|'timing'|'bait'|null;
  foot:Foot;aid:'auto'|'on'|'off';
}
export function describePracticeRecord(record:{key:string;best:number}):PracticeRecordDetails|null {
  if(!sanitizePracticeRecords([record]).length)return null;
  const [,role,shooter,keeper,difficulty,speed,marks,gaze,feints,technique,runUp,objective,foot,aid]=JSON.parse(record.key) as
    [1,Role,string,string,Difficulty,.5|.75|1,'shooter'|'keeper'|null,boolean,0|1.5|null,Technique|null,RunUp|null,boolean|TargetZone|'tour'|'timing'|'bait'|null,Foot,'auto'|'on'|'off'];
  return {...record,role,shooter,keeper,difficulty,speed,marks,gaze,feints,technique,runUp,objective,foot,aid};
}
/** Recent improvements first; do not sort or compare records with different conditions. */
export function practiceHistory(records:PracticeRecords,role:Role):PracticeRecordDetails[]{
  return sanitizePracticeRecords(records).flatMap(record=>{const detail=describePracticeRecord(record);return detail?.role===role?[detail]:[];});
}
/** Repeat only an exactly comparable, fresh drill. This never changes the user's global settings or squad. */
export function repeatPracticeRecord(record:PracticeRecordDetails,context:{squad:Squad;foot:Foot;aid:'auto'|'on'|'off'}):Scenario|null{
  const {role,shooter,keeper,foot,aid}=record,{squad}=context;
  if((role==='keeper'&&context.foot!==foot)||context.aid!==aid||cardOf(shooter)?.kind!=='taker'||cardOf(keeper)?.kind!=='keeper')return null;
  const own=role==='shooter'?shooter:keeper,rival=role==='shooter'?keeper:shooter;
  if(own!==(role==='shooter'?squad.takers[0]:squad.keeper)||membersOf(squad).includes(rival))return null;
  const s:Scenario={manualRecord:true,human:role,view:role,shooter,keeper,difficulty:record.difficulty,patch:{...(record.feints===null?{}:{feintRate:record.feints}),...(role==='keeper'&&record.objective==='bait'?BAIT_TRAINING_PATCH:{})},scale:record.speed,marks:record.marks,gaze:record.gaze,choose:true,
    ...(role==='keeper'&&record.technique?{technique:record.technique}:{}),
    ...(role==='keeper'&&record.runUp?{cpuRunUp:record.runUp}:{}),
    ...(role==='keeper'&&record.objective===true?{readDrill:true}:{}),
    ...(role==='keeper'&&record.objective==='bait'?{baitDrill:true}:{}),
    // Old records may deliberately keep a different leg. The row displays
    // that foot and the replay is keyed by the actual old conditions.
    ...(role==='shooter'&&takerProfile(shooter).foot!==foot?{historicalFoot:foot}:{}),
    ...(role==='shooter'&&record.objective==='tour'?{targetTour:true}:{}),
    ...(role==='shooter'&&record.objective==='timing'?{releaseDrill:true}:{}),
    ...(role==='shooter'&&typeof record.objective==='number'?{targetZone:record.objective}:{})};
  const reconstructed=s.targetTour?keyForTour(s,shooter,keeper,foot,aid):keyForPractice(s,shooter,keeper,foot,aid);
  return reconstructed===record.key?s:null;
}
