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
  it('keeps the absolute kick number even when the sudden-death strip rolls forward', () => {
    expect(visibleScoreKicks([true,true,false,true,true,false], 5).map(k => k.n)).toEqual([2,3,4,5,6]);
    expect(visibleScoreKicks(Array(12).fill(true), 5).map(k => k.n)).toEqual([8,9,10,11,12]);
  });
});
