import {expect,it} from 'vitest';
import {beginGuardedCrossChallenge,recordGuardedCross,nextGuardedCross,GUARDED_CROSSES} from './guardedCrossChallenge';
it('preselects five guarded feeds, covers every keeper lane and avoids a repeated boundary',()=>{
  const r=beginGuardedCrossChallenge(()=>.2);
  expect(r.feeds).toHaveLength(5);expect(r.attempts).toBe(0);expect(r.goals).toBe(0);
  expect(new Set(r.feeds.slice(0,3).map(f=>f.guard))).toEqual(new Set([-1,0,1]));
  expect(r.feeds[2]!.guard).not.toBe(r.feeds[3]!.guard);
  for(const f of r.feeds){expect([-1,1]).toContain(f.side);expect(f.arrival).toBeGreaterThanOrEqual(1.25);expect(f.arrival).toBeLessThanOrEqual(1.65);}
  expect(GUARDED_CROSSES).toBe(5);
});
it('keeps the same cross through interruption, counts only actual judged attempts, and caps at five',()=>{
  let draws=0;let r=beginGuardedCrossChallenge(()=>{draws++;return .5;});const n=draws,first=nextGuardedCross(r);
  expect(nextGuardedCross(r)).toEqual(first);expect(draws).toBe(n);
  expect(recordGuardedCross(r,null)).toBe(r);
  const original=r;
  for(const result of ['goal','saved','noContact','miss','goal'] as const)r=recordGuardedCross(r,result);
  expect(r.attempts).toBe(5);expect(r.goals).toBe(2);expect(r.history).toEqual(['goal','saved','noContact','miss','goal']);
  expect(nextGuardedCross(r)).toBeNull();expect(recordGuardedCross(r,'goal')).toBe(r);
  expect(original.attempts).toBe(0);expect(original.history).toEqual([]);
});
