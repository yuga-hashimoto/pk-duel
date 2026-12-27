import type { KickResult } from './types';

/** The keeper faces the shooter. World +x is the keeper's screen left. */
export const readSide = (x:number): -1|0|1 => Math.abs(x)<0.9?0:x>0?-1:1;
export type ReadVerdict = 'correct' | 'wrong' | 'late' | 'noCommit';
export interface ReadDrillResult { side: -1|0|1; verdict: ReadVerdict }

/** Judge the intended CPU direction before contact; neither execution error nor save physics changes the read. */
export function readDrillVerdict(r:Pick<KickResult,'target'|'keeperTarget'>,beforeContact:boolean|null):ReadDrillResult {
  const side=readSide(r.target.x);
  const verdict=beforeContact===null||!r.keeperTarget?'noCommit':!beforeContact?'late':readSide(r.keeperTarget.x)===side?'correct':'wrong';
  return {side,verdict};
}
