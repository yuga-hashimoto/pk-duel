import {feintReview} from './decisionReview';
import type {KickResult} from './types';

export const BAIT_TRAINING_PATCH={bait:5,punish:0} as const;

export type BaitDrillVerdict='baited'|'noFeint'|'plan'|'punish'|'unknown';
/** Learn how to provoke the CPU's decision, not whether the resulting ball was saved. */
export function baitDrillVerdict(result:Pick<KickResult,'keeperFeints'|'decisions'>):BaitDrillVerdict{
  const f=result.keeperFeints;
  if(f?.count===0&&f.firstAt===null)return 'noFeint';
  const strategy=feintReview(result)?.strategy;
  return strategy==='baited'||strategy==='plan'||strategy==='punish'?strategy:'unknown';
}
