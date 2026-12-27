import { describe, expect, it } from 'vitest';
import { scoreMetric, scoreMarkKey, visibleScoreKicks } from './scoreSemantics';

describe('scoreboard semantics', () => {
  it('distinguishes a goal tally, saves, and daily keeper prevention rather than falsely crediting a save', () => {
    expect(scoreMetric('shooter', false)).toBe('goals');
    expect(scoreMetric('keeper', false)).toBe('saves');
    expect(scoreMetric('keeper', true)).toBe('noGoalKicks');
    expect(scoreMetric('shootout', false)).toBe('goals');
    expect(scoreMetric('duel', false)).toBe('goals');
    expect(scoreMarkKey('saves', true)).toBe('saved');
    expect(scoreMarkKey('saves', false)).toBe('kickNotSaved');
    expect(scoreMarkKey('noGoalKicks', true)).toBe('kickNoGoal');
    expect(scoreMarkKey('noGoalKicks', false)).toBe('goal');
    expect(scoreMarkKey('goals', true)).toBe('goal');
    expect(scoreMarkKey('goals', false)).toBe('kickNoGoal');
    expect(scoreMarkKey('goals', undefined)).toBe('kickPending');
  });
  it('labels each actual slot and leaves pending kicks distinct', () => {
    expect(visibleScoreKicks([true, false], 3)).toEqual([
      { n: 1, result: true }, { n: 2, result: false }, { n: 3, result: undefined },
    ]);
    expect(visibleScoreKicks([], 10)).toHaveLength(10);
  });
  it('shows the live attempt even after the regular five slots have all been filled',()=>{
    expect(visibleScoreKicks([true,true,true,true,true],5,true)).toEqual([
      {n:2,result:true},{n:3,result:true},{n:4,result:true},{n:5,result:true},{n:6,result:undefined,current:true},
    ]);
    expect(visibleScoreKicks(Array(12).fill(true),5,true).at(-1)).toEqual({n:13,result:undefined,current:true});
    expect(visibleScoreKicks([true,true],3,true)).toEqual([{n:1,result:true},{n:2,result:true},{n:3,result:undefined,current:true}]);
    expect(visibleScoreKicks([true,true],3,false).some(k=>k.current)).toBe(false);
  });
  it('keeps the absolute kick number even when the sudden-death strip rolls forward', () => {
    expect(visibleScoreKicks([true,true,false,true,true,false], 5).map(k => k.n)).toEqual([2,3,4,5,6]);
    expect(visibleScoreKicks(Array(12).fill(true), 5).map(k => k.n)).toEqual([8,9,10,11,12]);
  });
});
