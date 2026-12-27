import type {Outcome} from '../core/types';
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

/** A voluntary speed step after three consecutive objective successes at the current pace. */
export function nextPracticeSpeed(scale: number, streak: number): .75 | 1 | null {
  if (streak < 3) return null;
  return scale === .5 ? .75 : scale === .75 ? 1 : null;
}

export interface PaceProgress {scale:number;attempts:number;successes:number}
/** Counts separately at the pace used for the completed kick, with immutable snapshots. */
export function paceAttempt(rows:readonly PaceProgress[],scale:number,success:boolean):PaceProgress[]{
  const prior=rows.find(r=>r.scale===scale);
  if(!prior)return [...rows,{scale,attempts:1,successes:Number(success)}];
  return rows.map(r=>r===prior?{...r,attempts:r.attempts+1,successes:r.successes+Number(success)}:r);
}

/** Actual completed objective results, never persistent or part of match rewards. */
export interface PracticeResult {attempt:number;achieved:boolean;outcome:Outcome;scale:number}
export const RECENT_PRACTICE_LIMIT=20;
export function appendPracticeResult(rows:readonly PracticeResult[],row:PracticeResult):PracticeResult[]{
  return [...rows.slice(-(RECENT_PRACTICE_LIMIT-1)),{...row}];
}
