import { beforeAll, describe, expect, it } from 'vitest';
import { STARTER_CARDS, STARTERS } from './cards';
import { DuelKick } from './duel/duelKick';
import { setupOf, type KickSpec, type PlayerInfo } from './duel/protocol';
import { GENTLE_POWER, launch, paceOf, strike, TECHNIQUES, type KickTuning } from './kick';
import { Rng } from './rng';
import type { KickCommand, Technique } from './types';
import { initPhysics, PkWorld } from './world';
import { waitsForBall } from './ai/keeperAI';
import { learnt, trait } from './stats';

let world: PkWorld, second: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); second = new PkWorld(); });
const strong: KickTuning = { window: 0.04, errorScale: 0, accuracy: 1, shotPower: 1 };
const command = (technique: Technique, power: number, y: number, timingError = 0): KickCommand => ({ technique, aim: { x: 2.7, y }, power, timingError, curl: 0 });

describe('a soft ball', () => {
  it('keeps the usual pace from a gentle stroke on, and falls without a step below it', () => {
    for (const t of ['inside', 'curl', 'outside', 'low'] as const) {
      const [from, to] = TECHNIQUES[t].speed;
      for (const p of [GENTLE_POWER, 0.5, 1]) expect(paceOf(t, p, 1)).toBeCloseTo(from + (to - from) * p, 8);
      let last = 0;
      for (let p = 0; p <= 1; p += 0.01) { const v = paceOf(t, p, 1); expect(v).toBeGreaterThanOrEqual(last); expect(v - last).toBeLessThan(last ? 0.6 : 13); last = v; }
    }
    expect(paceOf('inside', 0, 0.5)).toBeCloseTo(12.4, 5); expect(paceOf('low', 0, 0.15)).toBe(8); expect(paceOf('panenka', 0, 1.5)).toBe(TECHNIQUES.panenka.speed[0]);
  });
  it('stays soft for a strong leg, and neither a slow run-up nor a late foot takes it lower', () => {
    const speed = (c: KickCommand, runUp: 'normal' | 'short' = 'normal') => strike(c, strong, new Rng(1), 'right', runUp).speed;
    expect(speed(command('inside', 0, 0.5))).toBeCloseTo(12.4, 5);
    expect(speed(command('inside', 0, 0.5, 0.5), 'short')).toBeCloseTo(12.4, 5);
    expect(speed(command('low', 0, 0.15, 0.5), 'short')).toBeCloseTo(8, 5);
    expect(speed(command('inside', 0.6, 0.5))).toBeCloseTo(15.5 + 8.5 * 0.6 + 2, 5);
  });
  it('still gets to where it was aimed, anywhere in the goal', () => {
    for (const technique of ['inside', 'curl', 'outside', 'low'] as const) for (const x of [-3.3, -1.6, 0, 1.6, 3.3]) for (const y of technique === 'low' ? [0.15] : [0.2, 0.8, 1.4, 2.1]) {
      const l = launch(technique, { x, y }, paceOf(technique, 0, y), 'right', 0, 0, new Rng(1));
      world.reset(); world.kick(l.vel, l.spin, l);
      for (let i = 0; i < 480 && !world.outcome; i++) world.step();
      const name = `${technique} ${x} ${y}`;
      expect(world.crossing, name).not.toBeNull(); expect(world.outcome, name).toBe('goal');
      expect(Math.abs(world.crossing!.x - x), name).toBeLessThan(technique === 'low' ? 0.35 : 0.1);
      if (technique !== 'low') expect(Math.abs(world.crossing!.y - y), name).toBeLessThan(0.15);
    }
  });
  it('is waited for only by a keeper who has seen you play it', () => {
    const shot = (speed: number, technique: Technique = 'inside') => trait({ role: 'shooter', target: { x: 2.7, y: 0.5 }, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: 0, speed, technique });
    expect(shot(20)).toBe(2); expect(shot(12.4)).toBe(14); expect(shot(12.5, 'panenka')).toBe(2);
    const soft = (...speeds: number[]) => learnt(speeds.map((v) => shot(v))).soft;
    expect(soft(20, 20, 20)).toBe(0); expect(soft(12.4)).toBeGreaterThan(0); expect(soft(12.4, 12.4)).toBeGreaterThan(soft(12.4));
    expect(learnt([14]).shots).toEqual(learnt([2]).shots);
    expect(waitsForBall(1, 0)).toBe(0); expect(waitsForBall(0.3, 1)).toBe(0); expect(waitsForBall(0.8, 1)).toBeGreaterThan(0.2);
  });
  it('is judged the same on the server and on both phones, however long it is on its way', () => {
    const player = (id: string): PlayerInfo => ({ id, name: id, rating: 1500, squad: STARTERS, levels: STARTER_CARDS });
    for (const cpu of [null, 1] as const) for (const technique of ['inside', 'low'] as const) for (let seed = 1; seed <= 4; seed++) {
      const spec: KickSpec = { n: 0, shooter: 0, seed, pressure: 0, opens: 0, closes: 0 }, setup = setupOf([player('a'), player('b')], spec, 0, cpu);
      const run = (w: PkWorld, late: boolean) => {
        w.reset(); const k = new DuelKick(w, setup), step = k.line.stepOf(-0.2), move = { step, move: { k: 'shot' as const, shot: { technique, aim: { x: seed % 2 ? 2.7 : -2.7, y: technique === 'low' ? 0.15 : 0.6 }, power: 0, curl: 0 } } };
        if (late) { k.advance(step + 30); k.add(move); } else k.add(move);
        k.finish(); return k.sim.result!;
      };
      const server = run(world, false);
      expect(server).not.toBeNull(); expect(run(second, true)).toEqual(server);
    }
  });
});
