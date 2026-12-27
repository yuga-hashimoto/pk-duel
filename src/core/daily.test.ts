import { describe, expect, it } from 'vitest';
import { cardOf } from './cards';
import { dayOf } from './economy';
import { dailyChallenge,dailyBestAfter,dailySuccess,sanitizeDailyBest,EMPTY_DAILY,DAILY_KICKS } from './daily';

describe('offline daily challenge',()=>{
  it('keeps the five seeds and opponents stable over the same JST day, then changes role next day',()=>{
    const before=dayOf(Date.parse('2026-12-27T14:59:59Z')), after=dayOf(Date.parse('2026-12-27T15:00:00Z'));
    const c=dailyChallenge(before), next=dailyChallenge(after);
    expect(c).toEqual(dailyChallenge(before));
    expect(c.seeds).toHaveLength(DAILY_KICKS);
    expect(new Set(c.seeds).size).toBe(DAILY_KICKS);
    expect(c.seeds).not.toEqual(next.seeds);
    expect(c.role).not.toBe(next.role);
    expect(c.keepers).toHaveLength(DAILY_KICKS);
    expect(c.takers).toHaveLength(DAILY_KICKS);
    for(const id of c.keepers)expect(cardOf(id)?.kind).toBe('keeper');
    for(const id of c.takers)expect(cardOf(id)?.kind).toBe('taker');
  });
  it('only records completed five-kick runs, retaining the best score for the day',()=>{
    const hits=[true,true,false,true,false];
    expect(dailyBestAfter(EMPTY_DAILY,100,hits.slice(0,4))).toEqual(EMPTY_DAILY);
    const first=dailyBestAfter(EMPTY_DAILY,100,hits);
    expect(first).toEqual({day:100,best:3});
    expect(dailyBestAfter(first,100,[false,false,false,false,false])).toEqual(first);
    expect(dailyBestAfter(first,100,[true,true,true,true,false])).toEqual({day:100,best:4});
    expect(dailyBestAfter(first,101,[false,false,false,false,false])).toEqual({day:101,best:0});
    expect(dailyBestAfter(first,99,[true,true,true,true,true])).toEqual(first);
  });
  it('credits keeping the ball out, even if the CPU shoots off target',()=>{
    expect(['goal','saved','miss','post'].map(outcome=>dailySuccess('keeper',outcome as 'goal'|'saved'|'miss'|'post'))).toEqual([false,true,true,true]);
    expect(['goal','saved','miss','post'].map(outcome=>dailySuccess('shooter',outcome as 'goal'|'saved'|'miss'|'post'))).toEqual([true,false,false,false]);
  });
  it('safely loads old or corrupt settings',()=>{
    expect(sanitizeDailyBest(undefined)).toEqual(EMPTY_DAILY);
    expect(sanitizeDailyBest({day:100,best:4})).toEqual({day:100,best:4});
    for(const raw of [{day:100,best:100},{day:NaN,best:3},{day:-1,best:5},{day:10,best:2.5},null])expect(sanitizeDailyBest(raw)).toEqual(EMPTY_DAILY);
  });
});
