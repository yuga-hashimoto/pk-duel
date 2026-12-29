import type {FreeKickPosition} from './freeKickDrill';
import type {Outcome} from './types';
export const FREE_KICK_CHALLENGE_KICKS=5;
export interface FreeKickChallenge{
  readonly positions:readonly FreeKickPosition[];
  readonly attempts:number;
  readonly goals:number;
  readonly history:readonly Outcome[];
}

/** Fix all five real starting positions before play. The first bag includes
 * every spot; a second bag cannot repeat the boundary. */
export function beginFreeKickChallenge(random:()=>number):FreeKickChallenge{
  const bag=():FreeKickPosition[]=>{
    const a:FreeKickPosition[]=['left','center','right'];
    for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[a[i],a[j]]=[a[j]!,a[i]!];}
    return a;
  };
  const first=bag(),second=bag();
  if(first.at(-1)===second[0])[second[0],second[1]]=[second[1]!,second[0]!];
  return {positions:[...first,...second].slice(0,FREE_KICK_CHALLENGE_KICKS),attempts:0,goals:0,history:[]};
}
export function nextFreeKickPosition(run:FreeKickChallenge):FreeKickPosition|null{return run.positions[run.attempts]??null;}
/** Only an adjudicated attempt at the committed spot advances. */
export function recordFreeKickChallenge(run:FreeKickChallenge,position:FreeKickPosition,outcome:Outcome|null):FreeKickChallenge{
  if(outcome===null||run.attempts>=FREE_KICK_CHALLENGE_KICKS||nextFreeKickPosition(run)!==position)return run;
  return {...run,attempts:run.attempts+1,goals:run.goals+Number(outcome==='goal'),history:[...run.history,outcome]};
}
