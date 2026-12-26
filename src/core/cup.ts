import type { Difficulty } from './types';
export const CUP = [
  { difficulty: 'amateur', keeper: 'silva', shooter: 'vega' },
  { difficulty: 'pro', keeper: 'holm', shooter: 'nyberg' },
  { difficulty: 'world', keeper: 'seo', shooter: 'sorel' },
] as const satisfies readonly { difficulty: Difficulty; keeper: string; shooter: string }[];
export interface CupProgress { stage: number; best: number; medals: number }
export function cupResult(p: CupProgress, won: boolean): CupProgress {
  if (!won) return p;
  const stage = p.stage + 1;
  return { stage: stage % CUP.length, best: Math.max(p.best,stage), medals: p.medals + Number(stage === CUP.length) };
}
