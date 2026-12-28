import {expect,it} from 'vitest';
import {GOAL_HALF_W} from './constants';
import {beginHeaderTarget,headerLane,recordHeaderTarget,gradeHeaderTarget,HEADER_TARGET_CROSSES} from './headerTarget';

it('deals all three lanes before repeats, five crosses with a deterministic seed and no adjacent duplicate',()=>{
  let seed=7;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const a=beginHeaderTarget(random);seed=7;expect(beginHeaderTarget(random)).toEqual(a);
  expect(a.lanes).toHaveLength(HEADER_TARGET_CROSSES);expect(new Set(a.lanes.slice(0,3)).size).toBe(3);
  expect(a.lanes.every((lane,i)=>i===0||a.lanes[i-1]!==lane)).toBe(true);
  expect(a.attempts).toBe(0);expect(a.hits).toBe(0);expect(a.last).toBeNull();
});
it('uses equal goal-line thirds, valid actual goal crossing, and no aim or accidental non-goal contact',()=>{
  const edge=GOAL_HALF_W/3;
  expect(headerLane(-edge-.001)).toBe(-1);expect(headerLane(-edge)).toBe(0);
  expect(headerLane(edge)).toBe(0);expect(headerLane(edge+.001)).toBe(1);
  expect(gradeHeaderTarget(-1,'goal',{x:-2.4,y:1})).toEqual({grade:'hit',actual:-1});
  expect(gradeHeaderTarget(-1,'goal',{x:0,y:1})).toEqual({grade:'wrongLane',actual:0});
  for(const result of ['miss','noContact'] as const)expect(gradeHeaderTarget(-1,result,{x:-2.4,y:1})).toEqual({grade:'miss',actual:null});
  for(const crossing of [null,{x:NaN,y:1},{x:-9,y:1},{x:-2.4,y:-1},{x:-2.4,y:3}])expect(gradeHeaderTarget(-1,'goal',crossing)).toEqual({grade:'miss',actual:null});
});
it('counts exactly five judged crosses, keeps wrong-lane goals separate and can begin fresh without mutating the former set',()=>{
  const start=beginHeaderTarget(()=>.5);let r=start;
  for(let i=0;i<5;i++){
    const expected=r.lanes[i]!,x=i===2?2.35*(expected===1?-1:1):2.35*expected;
    r=recordHeaderTarget(r,i===3?'noContact':'goal',{x,y:1});
    expect(r.attempts).toBe(i+1);
    if(i===2)expect(r.last?.grade).toBe('wrongLane');
  }
  expect(r.hits).toBe(3);expect(recordHeaderTarget(r,'goal',{x:0,y:1})).toBe(r);
  expect(start.attempts).toBe(0);expect(start.hits).toBe(0);expect(beginHeaderTarget(()=>.5)).toEqual(start);
});
