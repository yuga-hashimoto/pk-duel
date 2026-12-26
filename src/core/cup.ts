import type { Difficulty } from './types';
export const CUP = [
  { difficulty: 'amateur', keeper: 'silva', shooter: 'vega', ja: '相手の助走と腰の向きに注目。', en: 'Watch the run-up and hips.' },
  { difficulty: 'pro', keeper: 'holm', shooter: 'nyberg', ja: 'GKの踏み込みを待って逆を狙う。', en: 'Wait for the keeper to commit.' },
  { difficulty: 'world', keeper: 'seo', shooter: 'sorel', ja: '両方の読みを使って決勝を突破。', en: 'Read both players to win the final.' },
] as const satisfies readonly { difficulty: Difficulty; keeper: string; shooter: string; ja: string; en: string }[];
export interface CupProgress { stage: number; best: number; medals: number }
export function cupResult(p: CupProgress, won: boolean): CupProgress {
  if (!won) return p;
  const stage = p.stage + 1;
  return { stage: stage % CUP.length, best: Math.max(p.best,stage), medals: p.medals + Number(stage === CUP.length) };
}
