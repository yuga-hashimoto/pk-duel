import type { Scenario } from './scenarios';
import type { Foot } from '../core/types';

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
      (role==='keeper'?typeof objective==='boolean':objective===null||(Number.isInteger(objective)&&objective>=0&&objective<=5))&&
      ['right','left'].includes(foot)&&['auto','on','off'].includes(aid);
  }catch{return false;}
}
/** Only intentionally configured, fresh, single-objective drills are comparable. Version
 * the key so a future gameplay rules change can keep incompatible records separate. */
export function keyForPractice(s:Scenario,shooter:string,keeper:string,foot:Foot,aid:'auto'|'on'|'off'):string|null {
  if(!s.manualRecord||!s.human||s.targetTour)return null;
  return JSON.stringify([1,s.human,shooter,keeper,s.difficulty,s.scale,s.marks,s.gaze,s.patch.feintRate??null,
    s.human==='keeper'?(s.technique??null):null,s.human==='keeper'?(s.cpuRunUp??null):null,
    s.human==='keeper'?!!s.readDrill:s.targetZone??null,foot,aid]);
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
    const previous=result.find(x=>x.key===r.key);
    if(previous)previous.best=Math.max(previous.best,r.best);
    else if(result.length<LIMIT)result.push({key:r.key,best:r.best});
  }
  return result;
}
export function practiceRecordAttempt(records:PracticeRecords,previous:string|null,streak:number,key:string|null,success:boolean):{records:PracticeRecords;streak:number} {
  if(key===null||!success)return {records,streak:0};
  const next=Math.min(MAX_STREAK,previous===key?streak+1:1);
  if(next<=practiceBest(records,key))return {records,streak:next};
  return {records:[{key,best:next},...records.filter(r=>r.key!==key)].slice(0,LIMIT),streak:next};
}
