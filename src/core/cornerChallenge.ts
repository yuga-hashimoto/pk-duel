import {beginGuardedCrossChallenge,type GuardedCrossRun} from './guardedCrossChallenge';
import type {CornerSide} from './cornerTaker';
import type {HeaderServe} from './headerDrill';

type Feed=Pick<HeaderServe,'arrival'|'corner'>;
/** Swing and flight time of one corner (1.9 to 2.25 s after the strike). */
export const cornerFeed=(random:()=>number):Feed=>({arrival:1.9+random()*.35,corner:{swing:random()<.5?'in':'out'}});
/** Five corners committed in advance: keeper lanes as in cross finishing, sides strictly alternating. */
export function beginCornerChallenge(random:()=>number,first:CornerSide):GuardedCrossRun{
  const run=beginGuardedCrossChallenge(random);
  return {...run,feeds:run.feeds.map((f,i)=>({...f,side:i%2?(-first as CornerSide):first,...cornerFeed(random)}))};
}
