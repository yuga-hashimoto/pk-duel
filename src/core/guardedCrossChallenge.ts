import type {HeaderAim,HeaderResult,HeaderServe} from './headerDrill';
export const GUARDED_CROSSES=5;
type GuardedServe=HeaderServe&{guard:HeaderAim};
export interface GuardedCrossRun{
  readonly feeds:readonly GuardedServe[];
  readonly attempts:number;
  readonly goals:number;
  readonly history:readonly HeaderResult[];
}

/** Precommit all five varied crosses before any player input. The first bag
 * covers every visible keeper lane and the second cannot repeat its boundary. */
export function beginGuardedCrossChallenge(random:()=>number):GuardedCrossRun{
  const bag=():HeaderAim[]=>{
    const a:HeaderAim[]=[-1,0,1];
    for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[a[i],a[j]]=[a[j]!,a[i]!];}
    return a;
  };
  const first=bag(),second=bag();
  if(first.at(-1)===second[0])[second[0],second[1]]=[second[1]!,second[0]!];
  const feeds=[...first,...second].slice(0,GUARDED_CROSSES).map(guard=>({guard,side:random()<.5?-1 as const:1 as const,arrival:1.25+random()*.4}));
  return {feeds,attempts:0,goals:0,history:[]};
}
/** Abandoning/interrupting a live cross doesn't advance its index or reroll. */
export function nextGuardedCross(run:GuardedCrossRun):GuardedServe|null{return run.feeds[run.attempts]??null;}
export function recordGuardedCross(run:GuardedCrossRun,result:HeaderResult|null):GuardedCrossRun{
  if(result===null||run.attempts>=GUARDED_CROSSES)return run;
  return {...run,attempts:run.attempts+1,goals:run.goals+Number(result==='goal'),history:[...run.history,result]};
}
