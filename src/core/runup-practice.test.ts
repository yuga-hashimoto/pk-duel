import { beforeAll, describe, expect, it } from 'vitest';
import { RUN_UP_ORDER, RUN_UPS } from './kick';
import { DIFFICULTIES } from './difficulty';
import { SHOOTERS, KEEPERS } from './roster';
import { KickSim, idleInput, type KickOptions } from './session';
import { noHabits, play } from './testkit';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const setup = (seed: number, extra: Partial<KickOptions> = {}): KickOptions => ({
  world, cfg: DIFFICULTIES.pro, seed, habits: noHabits, pressure: 0,
  shooter: { ...SHOOTERS[0]!, runUps: { normal: 1 } }, keeper: KEEPERS[0]!,
  human: 'keeper', playerFoot: 'right', ...extra,
});

describe('goalkeeper run-up drills', () => {
  it.each(RUN_UP_ORDER)('uses %s in the actual animation and finished kick, even outside the CPU repertoire', (runUp) => {
    const s = new KickSim(setup(7, { cpuRunUp: runUp }));
    expect(s.runUp).toBe(runUp);
    expect(s.shooter.plan.stutters).toEqual(RUN_UPS[runUp].stutters);
    expect(s.shooter.plan.hop).toBe(RUN_UPS[runUp].hop);
    const duration = runUp === 'normal' ? s.o.shooter.duration : RUN_UPS[runUp].duration;
    expect(Math.abs(s.shooter.plan.duration - duration)).toBeLessThan(0.13);
    expect(play(s, idleInput).runUp).toBe(runUp);
  });

  it('keeps the fixed run-up across new seeds without fixing the intended target', () => {
    const targets = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const s = new KickSim(setup(seed, { cpuRunUp: 'hop' }));
      expect(s.runUp).toBe('hop');
      targets.add(JSON.stringify(play(s, idleInput).target));
    }
    expect(targets.size).toBeGreaterThan(1);
  });

  it('leaves normal CPU selection and a human shooter unchanged', () => {
    expect(new KickSim(setup(7)).runUp).toBe('normal');
    expect(new KickSim(setup(7, { cpuRunUp: 'hop', human: 'shooter', runUp: 'short' })).runUp).toBe('short');
  });
});
