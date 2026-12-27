import { describe, expect, it } from 'vitest';
import { GOAL_HALF_W, GOAL_H } from './constants';
import { zoneIndex } from './stats';
import { TARGET_ZONES, isTargetZone, targetBounds, targetHit } from './targetDrill';
import type { KickResult, Vec2 } from './types';

const result = (outcome: KickResult['outcome'], crossing: Vec2 | null, target = {x:2.5,y:2}): Pick<KickResult,'outcome'|'crossing'|'target'> => ({outcome,crossing,target});
describe('goal placement drill', () => {
  it('marks success only when the real crossing, not the intended shot, scores in the selected zone', () => {
    expect(targetHit(result('goal',{x:-2.5,y:.6}),0)).toBe(true);
    expect(targetHit(result('goal',{x:2.5,y:2},{x:-2.5,y:.6}),0)).toBe(false);
    expect(targetHit(result('goal',{x:2.5,y:2}),5)).toBe(true);
  });
  it('does not count saves, posts, misses, missing or corrupt crossing as hits', () => {
    for (const outcome of ['saved','post','miss'] as const) expect(targetHit(result(outcome,{x:-2.5,y:.6}),0)).toBe(false);
    for (const crossing of [null,{x:NaN,y:.6},{x:-2.5,y:Infinity},{x:-GOAL_HALF_W-.01,y:.6},{x:-2.5,y:-.01},{x:-2.5,y:GOAL_H+.01}]) expect(targetHit(result('goal',crossing),0)).toBe(false);
  });
  it('draws the same six physical areas that are used to classify the crossing', () => {
    expect(TARGET_ZONES).toEqual([0,1,2,3,4,5]);
    for(const z of TARGET_ZONES) {
      const b=targetBounds(z), at={x:(b.left+b.right)/2,y:(b.bottom+b.top)/2};
      expect(zoneIndex(at)).toBe(z);expect(targetHit(result('goal',at),z)).toBe(true);
    }
    expect(targetBounds(0)).toEqual({left:-GOAL_HALF_W,right:-1.22,bottom:0,top:1.15});
    expect(targetBounds(5)).toEqual({left:1.22,right:GOAL_HALF_W,bottom:1.15,top:GOAL_H});
    expect(targetHit(result('goal',{x:-1.22,y:1.15}),1)).toBe(true);
  });
  it('accepts zero as a zone and rejects malformed persisted targets', () => {
    for(const z of TARGET_ZONES)expect(isTargetZone(z)).toBe(true);
    for(const invalid of [null,undefined,'0',6,-1,1.5,NaN,Infinity])expect(isTargetZone(invalid)).toBe(false);
  });
});
