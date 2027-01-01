import { beforeAll, describe, expect, it } from 'vitest';
import { DT } from '../constants';
import { PLAIN_KEEPER, PLAIN_SHOOTER } from '../cards/skills';
import { habits, learnt, zoneIndex } from '../stats';
import { initPhysics, PkWorld } from '../world';
import { DuelKick, type DuelSetup, type Stamped } from './duelKick';
import { paceAt, Timeline } from './timeline';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const setup = (seed: number, p: Partial<DuelSetup> = {}): DuelSetup => ({ seed, pressure: 0, foot: 'right', runUp: 'normal', skill: { shooter: PLAIN_SHOOTER, keeper: PLAIN_KEEPER }, habits: habits([]), cpu: null, ...p });
const moves = (k: DuelKick): Stamped[] => {
  const at = (t: number) => k.line.stepOf(t);
  return [{ step: at(-1), move: { k: 'look', dir: 1 } }, { step: at(-0.6), move: { k: 'feint', dir: -1 } }, { step: at(-0.2), move: { k: 'shot', shot: { technique: 'curl', aim: { x: 2.6, y: 0.9 }, power: 0.7, curl: 0.3 } } }, { step: at(-0.1), move: { k: 'dive', x: 2.7, y: 0.9 } }];
};
const path = (seed: number, deliver: (k: DuelKick, m: Stamped[]) => void) => {
  world.reset(); const k = new DuelKick(world, setup(seed)); deliver(k, moves(k)); k.finish();
  // Everybody looks at the same moment, after even the longest kick is over.
  const end = JSON.stringify(k.sim.result); k.advance(Math.max(k.step, k.line.stepOf(4.5)));
  return end + JSON.stringify([world.ball.pos, k.sim.keeperPose.root, k.sim.shooterPose.rot.head]);
};

describe('timeline', () => {
  it('slows before the strike and is back at full speed after it', () => {
    expect(paceAt(-1)).toBe(1); expect(paceAt(-0.3)).toBeLessThan(0.6); expect(paceAt(0.1)).toBe(1);
  });
  it('converts steps to seconds and back', () => {
    const l = new Timeline(-2.1);
    for (const n of [0, 1, 50, 170, 200, 252, 300, 400]) { expect(l.stepAt(l.realAt(n) + 1e-7)).toBe(n); expect(l.stepAt(l.realAt(n + 1) - 1e-6)).toBe(n); }
    expect(l.stepAt(-3)).toBe(0); expect(l.timeOf(l.stepOf(-0.5))).toBeCloseTo(-0.5, 6); expect(l.realAt(252)).toBeGreaterThan(252 * DT + 0.5);
  });
});

describe('a kick between two people', () => {
  it('ends the same however late and in whatever order the moves arrive', () => {
    for (const seed of [1, 2, 3, 4]) {
      const known = path(seed, (k, m) => m.forEach((x) => k.add(x)));
      expect(path(seed, (k, m) => { for (const x of m) { k.advance(x.step + 37); expect(k.add(x)).toBe(true); } })).toBe(known);
      expect(path(seed, (k, m) => { k.advance(k.line.stepOf(0.12)); for (const x of [...m].reverse()) k.add(x); })).toBe(known);
      expect(path(seed, (k, m) => { k.finish(); for (const x of m) k.add(x); })).toBe(known);
    }
  });
  it('is not changed by what the world was used for before', () => {
    const a = path(9, (k, m) => m.forEach((x) => k.add(x)));
    path(12, (k, m) => m.forEach((x) => k.add(x)));
    expect(path(9, (k, m) => m.forEach((x) => k.add(x)))).toBe(a);
  });
  it('lets the CPU play either side', () => {
    for (const cpu of ['shooter', 'keeper'] as const) { world.reset(); const k = new DuelKick(world, setup(5, { cpu })); k.finish(); expect(k.sim.result).not.toBeNull(); expect(k.sim.result!.decisions.map((d) => d.by)).toEqual([cpu]); }
  });
  it('ignores a second flick and a second dive', () => {
    const one = path(3, (k, m) => m.forEach((x) => k.add(x)));
    expect(path(3, (k, m) => { m.forEach((x) => k.add(x)); k.add({ step: m[2]!.step + 5, move: { k: 'shot', shot: { technique: 'low', aim: { x: -3, y: 0.1 }, power: 1, curl: 0 } } }); k.add({ step: m[3]!.step + 3, move: { k: 'dive', x: -3, y: 1 } }); })).toBe(one);
  });
});

it('a keeper driven by the CPU gets used to the same kick, down the middle or into a corner', () => {
  const rate = (x: number, before: number) => { let goals = 0; const n = 50, aim = { x, y: 0.5 };
    for (let i = 0; i < n; i++) { world.reset(); const k = new DuelKick(world, setup(11 + i * 917, { cpu: 'keeper', level: 0.5, habits: learnt(Array.from({ length: before }, () => zoneIndex(aim))) })); k.add({ step: k.line.stepOf(-0.12), move: { k: 'shot', shot: { technique: 'inside', aim, power: 0.6, curl: 0 } } }); k.finish(); if (k.sim.result!.outcome === 'goal') goals++; }
    return goals / n; };
  for (const x of [0, 2.75]) { const fresh = rate(x, 0), known = rate(x, 7); /* now and then he waits to see the ball, which pays down the middle */ expect(fresh, `${x}`).toBeGreaterThan(0.55); expect(known, `${x}`).toBeLessThan(fresh - 0.3); }
}, 40_000);
