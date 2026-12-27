import type {KickResult,Role} from './types';
const finite=(n:number|null|undefined):n is number=>typeof n==='number'&&Number.isFinite(n);

/** Read only the opponent's recorded decision, never infer one from the outcome. */
export function decisionReview(result:Pick<KickResult,'decisions'|'keeperCommitAt'|'shooterLockedAt'|'timingErrorMs'>,role:Role) {
  const cpu=result.decisions.find(log=>log.by===(role==='keeper'?'shooter':'keeper'));
  if(!cpu||!finite(cpu.lockedAt))return null;
  const own=role==='keeper'?result.keeperCommitAt:result.timingErrorMs===null?null:result.shooterLockedAt;
  const ownAt=finite(own)?own:null;
  return {
    opponentAt:cpu.lockedAt,ownAt,
    observedAt:finite(cpu.newestObservation)&&cpu.newestObservation<=cpu.lockedAt?cpu.newestObservation:null,
    reactionMs:finite(cpu.reactionDelay)&&cpu.reactionDelay>=0?Math.round(cpu.reactionDelay*1000):null,
    offsetMs:ownAt===null?null:Math.round((ownAt-cpu.lockedAt)*1000),
  };
}

/** A jump labelled as the decision instant must not be silently clamped to an unrelated frame. */
export function replayHasTime(t:number|null,start:number,end:number):boolean {
  return finite(t)&&finite(start)&&finite(end)&&start<end&&t>=start&&t<=end;
}
