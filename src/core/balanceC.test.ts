import { beforeAll, expect, it } from 'vitest';
import { idleInput } from './session';
import { habits } from './stats';
import { SIM_TIMEOUT, makeSim, noHabits, play, successRate } from './testkit';
import type { KickRecord } from './types';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

it.each(['pro'] as const)('shooter on %s: watching the keeper beats flicking without looking', (d) => {
  const watch = successRate(world, d, 'shooter', 'observer', 400), guess = successRate(world, d, 'shooter', 'random', 400);
  expect(watch).toBeGreaterThan(guess + 0.02); expect(watch).toBeGreaterThan(0.78); expect(guess).toBeLessThan(0.85);
}, SIM_TIMEOUT);

it('the keeper learns a shooter who always picks the same corner', () => {
  const rec = { role: 'shooter', target: { x: 2.7, y: 0.5 }, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.1, timingErrorMs: 0 } as KickRecord;
  const known = habits(Array.from({ length: 10 }, () => rec));
  const saves = (h: typeof noHabits) => {
    let saved = 0;
    for (let i = 0; i < 40; i++) {
      const r = play(makeSim(world, 'legend', i, 'shooter', h), (s) => ({ ...idleInput(), start: true, shot: s.t > -0.2 ? { technique: 'inside', aim: { x: 2.7, y: 0.5 }, power: 0.6, curl: 0 } : null }));
      if (r.outcome === 'saved') saved++;
    }
    return saved;
  };
  expect(saves(known)).toBeGreaterThan(saves(noHabits));
});
