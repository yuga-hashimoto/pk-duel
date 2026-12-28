import {GOAL_HALF_W,GOAL_H} from './constants';
import type {HeaderAim,HeaderResult} from './headerDrill';
import type {Vec2} from './types';

export const HEADER_TARGET_CROSSES=5;
const LANES=[-1,0,1] as const;
export type HeaderTargetVerdict={grade:'hit'|'wrongLane'|'miss';actual:HeaderAim|null};
export interface HeaderTargetRun{
  readonly lanes:readonly HeaderAim[];
  readonly attempts:number;
  readonly hits:number;
  readonly last:HeaderTargetVerdict|null;
  readonly history:readonly HeaderTargetVerdict[];
}

/** A shuffled first bag covers every lane; the second cannot repeat the boundary. */
export function beginHeaderTarget(random:()=>number):HeaderTargetRun{
  const bag=():HeaderAim[]=>{
    const a:HeaderAim[]=[...LANES];
    for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[a[i],a[j]]=[a[j]!,a[i]!];}
    return a;
  };
  const first=bag(),second=bag();
  if(first.at(-1)===second[0])[second[0],second[1]]=[second[1]!,second[0]!];
  return {lanes:[...first,...second].slice(0,HEADER_TARGET_CROSSES),attempts:0,hits:0,last:null,history:[]};
}

/** Classify the ball centre at the actual goal-line crossing, not its intended aim. */
export function headerLane(x:number):HeaderAim|null{
  if(!Number.isFinite(x)||Math.abs(x)>=GOAL_HALF_W)return null;
  return x<-GOAL_HALF_W/3?-1:x>GOAL_HALF_W/3?1:0;
}
export function gradeHeaderTarget(target:HeaderAim,result:HeaderResult,crossing:Vec2|null):HeaderTargetVerdict{
  const actual=result==='goal'&&crossing&&Number.isFinite(crossing.y)&&crossing.y>=0&&crossing.y<GOAL_H?headerLane(crossing.x):null;
  return {grade:actual===null?'miss':actual===target?'hit':'wrongLane',actual};
}
/** Called only for a judged cross; never for an interrupted one. */
export function recordHeaderTarget(run:HeaderTargetRun,result:HeaderResult,crossing:Vec2|null):HeaderTargetRun{
  if(run.attempts>=HEADER_TARGET_CROSSES)return run;
  const last=gradeHeaderTarget(run.lanes[run.attempts]!,result,crossing);
  return {...run,attempts:run.attempts+1,hits:run.hits+Number(last.grade==='hit'),last,history:[...run.history,last]};
}
