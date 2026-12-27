import type { KickResult } from './types';

/** The keeper faces the shooter. World +x is the keeper's screen left. */
export const readSide = (x:number): -1|0|1 => Math.abs(x)<0.9?0:x>0?-1:1;
export type ReadVerdict = 'correct' | 'wrong' | 'late' | 'noCommit';
export interface ReadDrillResult { side: -1|0|1; choice: -1|0|1|null; commitMs: number|null; verdict: ReadVerdict }

/** Judge the intended CPU direction before contact; neither execution error nor save physics changes the read. */
export function readDrillVerdict(r:Pick<KickResult,'target'|'keeperTarget'|'keeperCommitAt'>,beforeContact:boolean|null):ReadDrillResult {
  const side=readSide(r.target.x);
  const choice=beforeContact===null||!r.keeperTarget?null:readSide(r.keeperTarget.x);
  const commitMs=choice!==null&&r.keeperCommitAt!==null&&Number.isFinite(r.keeperCommitAt)?Math.round(r.keeperCommitAt*1000):null;
  const verdict=choice===null?'noCommit':!beforeContact?'late':choice===side?'correct':'wrong';
  return {side,choice,commitMs,verdict};
}
