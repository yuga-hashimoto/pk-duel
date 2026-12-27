import { KICKS_EACH } from '../core/match';
import type { GameMode } from '../core/types';
import type { Key } from '../i18n';

/** A normal keeper series counts saves; daily and survival keeper challenges count all no-goal attempts. */
export type ScoreMetric = 'goals' | 'saves' | 'noGoalKicks';

export function scoreMetric(mode: GameMode, noGoalRule: boolean): ScoreMetric {
  return mode === 'keeper' ? noGoalRule ? 'noGoalKicks' : 'saves' : 'goals';
}

/** The boolean is the tally's success, not always a goal or a save. */
export function scoreMarkKey(metric: ScoreMetric, result: boolean | undefined): Key {
  if (result === undefined) return 'kickPending';
  if (metric === 'saves') return result ? 'saved' : 'kickNotSaved';
  if (metric === 'noGoalKicks') return result ? 'kickNoGoal' : 'goal';
  return result ? 'goal' : 'kickNoGoal';
}

/** Preserve the existing rolling sudden-death window and label absolute kick indices. */
export function visibleScoreKicks(kicks: readonly boolean[], slots: number, active=false): { n: number; result: boolean | undefined; current?:true }[] {
  const current=active?kicks.length+1:0;
  const n=Math.max(slots,kicks.length,current);
  const from=n>10?n-5:slots===KICKS_EACH&&n>KICKS_EACH?n-KICKS_EACH:0;
  // The live kick is the first unrecorded attempt, including extra rounds.
  return Array.from({length:n-from},(_,i)=>({n:i+from+1,result:kicks[i+from],...(i+from+1===current?{current:true as const}:{})}));
}
