import {describe,expect,it} from 'vitest';
import type {KickResult,DecisionLog} from './types';
import {decisionReview,replayHasTime} from './decisionReview';
const shooter:DecisionLog={by:'shooter',lockedAt:-.3,reactionDelay:.26,newestObservation:-.57,target:{x:2,y:1},strategy:'plan'};
const keeper:DecisionLog={by:'keeper',lockedAt:-.05,reactionDelay:.17,newestObservation:-.24,target:{x:-2,y:1},strategy:'read'};
const result={decisions:[shooter,keeper],keeperCommitAt:-.45,shooterLockedAt:-.2,timingErrorMs:0} as Pick<KickResult,'decisions'|'keeperCommitAt'|'shooterLockedAt'|'timingErrorMs'>;
describe('practice decision timeline',()=>{
  it('uses the actual opponent decision for each role and preserves the signed input offset',()=>{
    expect(decisionReview(result,'keeper')).toMatchObject({opponentAt:-.3,ownAt:-.45,offsetMs:-150,observedAt:-.57,reactionMs:260});
    expect(decisionReview({...result,shooterLockedAt:.08},'shooter')).toMatchObject({opponentAt:-.05,ownAt:.08,offsetMs:130,observedAt:-.24,reactionMs:170});
  });
  it('does not invent a player input for a missed flick or automatic central block',()=>{
    expect(decisionReview({...result,timingErrorMs:null},'shooter')).toMatchObject({ownAt:null,offsetMs:null});
    expect(decisionReview({...result,keeperCommitAt:null},'keeper')).toMatchObject({ownAt:null,offsetMs:null});
  });
  it('does not invent an opponent decision or observation',()=>{
    expect(decisionReview({...result,decisions:[]},'keeper')).toBeNull();
    expect(decisionReview({...result,decisions:[{...shooter,lockedAt:NaN}]},'keeper')).toBeNull();
    expect(decisionReview({...result,decisions:[{...shooter,newestObservation:-Infinity}]},'keeper')).toMatchObject({observedAt:null});
    expect(decisionReview({...result,decisions:[{...shooter,newestObservation:-.4}]},'keeper')).toMatchObject({observedAt:null});
    expect(decisionReview({...result,decisions:[{...shooter,reactionDelay:-1}]},'keeper')).toMatchObject({observedAt:null,reactionMs:null});
  });
  it('only seeks an actual recorded time, not a clamped substitute',()=>{
    expect(replayHasTime(-.3,-1,1)).toBe(true);expect(replayHasTime(-1,-1,1)).toBe(true);
    expect(replayHasTime(-1.01,-1,1)).toBe(false);expect(replayHasTime(1.1,-1,1)).toBe(false);
    expect(replayHasTime(null,-1,1)).toBe(false);expect(replayHasTime(NaN,-1,1)).toBe(false);
    expect(replayHasTime(0,0,0)).toBe(false);
  });
});
