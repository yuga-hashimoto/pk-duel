import { beforeAll, expect, it } from 'vitest';
import { idleInput } from './session';
import { habits } from './stats';
import { makeSim, noHabits, play, successRate } from './testkit';
import type { KickRecord } from './types';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

it.each(['pro', 'world', 'legend'] as const)('shooter on %s: watching the keeper beats aiming early', (d) => {
  expect(successRate(world, d, 'shooter', 'observer', 50)).toBeGreaterThan(successRate(world, d, 'shooter', 'random', 50) + 0.1);
});

it('the keeper learns a shooter who always picks the same corner', () => {
  const rec = { role: 'shooter', target: { x: 2.7, y: 0.5 }, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.1 } as KickRecord;
  const known = habits(Array.from({ length: 10 }, () => rec));
  const saves = (h: typeof noHabits) => {
    let saved = 0;
    for (let i = 0; i < 40; i++) {
      const r = play(makeSim(world, 'legend', i, 'shooter', h), (s) => ({ ...idleInput(), start: true, holding: s.t > -0.67 && s.t < -0.12, released: s.t >= -0.12, aim: { x: s.t > -0.4 ? 2.7 : 0, y: 0.5 } }));
      if (r.outcome === 'saved') saved++;
    }
    return saved;
  };
  expect(saves(known)).toBeGreaterThan(saves(noHabits));
});
