import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SURVIVAL_LIMIT, survivalFinished, survivalScore, survivalBestAfter, sanitizeSurvivalBest, survivalSuccess } from './survival';
import { DEFAULTS, sanitize, Storage } from '../storage/db';

describe('goal streak survival', () => {
  it('continues beyond the normal solo series, ends on the first non-goal or the limit', () => {
    expect(survivalFinished([])).toBe(false);
    expect(survivalFinished(Array(10).fill(true))).toBe(false);
    expect(survivalFinished([true, true, false])).toBe(true);
    expect(survivalFinished([false])).toBe(true);
    expect(survivalFinished(Array(SURVIVAL_LIMIT).fill(true))).toBe(true);
    expect(survivalScore([true,true,false,true])).toBe(2);
    expect(survivalScore(Array(SURVIVAL_LIMIT+1).fill(true))).toBe(SURVIVAL_LIMIT);
  });
  it('only updates the personal best for a completed run, never for a quit or a weaker attempt', () => {
    expect(survivalBestAfter(3, [true,true,true,true])).toBe(3);
    expect(survivalBestAfter(3, [true,false])).toBe(3);
    expect(survivalBestAfter(3, [true,true,true,true,false])).toBe(4);
    expect(survivalBestAfter(0, [false])).toBe(0);
    expect(survivalBestAfter(3, Array(SURVIVAL_LIMIT).fill(true))).toBe(SURVIVAL_LIMIT);
  });
  it('loads a safe best from missing or corrupted settings', () => {
    expect(sanitize(null).survivalBest).toBe(0);
    expect(sanitize({survivalBest:12}).survivalBest).toBe(12);
    for (const v of [undefined,null,-1,1.2,NaN,'20',SURVIVAL_LIMIT+1]) expect(sanitizeSurvivalBest(v)).toBe(0);
  });
  it('persists the personal best without ordinary kick records', async () => {
    const a = await Storage.open('survival-best-test');
    await a.saveSettings({...DEFAULTS, survivalBest: 7}); a.close();
    const b = await Storage.open('survival-best-test');
    expect((await b.loadSettings()).survivalBest).toBe(7);
    expect(b.all()).toHaveLength(0);b.close();
  });
});

it('ends a keeper streak only when conceding a goal and keeps the shooter rule distinct',()=>{
  for(const outcome of ['goal','saved','miss','post'] as const){
    expect(survivalSuccess('shooter',outcome)).toBe(outcome==='goal');
    expect(survivalSuccess('keeper',outcome)).toBe(outcome!=='goal');
  }
});
it('persists a separate keeper best and repairs its missing or invalid value',async()=>{
  expect(sanitize(null).survivalKeeperBest).toBe(0);
  expect(sanitize({survivalBest:5,survivalKeeperBest:9})).toMatchObject({survivalBest:5,survivalKeeperBest:9});
  expect(sanitize({survivalKeeperBest:101}).survivalKeeperBest).toBe(0);
  const a=await Storage.open('keeper-survival-best');await a.saveSettings({...DEFAULTS,survivalBest:5,survivalKeeperBest:9});a.close();
  const b=await Storage.open('keeper-survival-best');expect(await b.loadSettings()).toMatchObject({survivalBest:5,survivalKeeperBest:9});expect(b.all()).toHaveLength(0);b.close();
});
