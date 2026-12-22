import { beforeAll, describe, expect, it } from 'vitest';
import { predictCrossing } from './ball';
import { BALL_SPOT, launch, RUN_UP_ORDER, TECHNIQUE_ORDER } from './kick';
import { REAL, zonesFor } from './realData';
import { Rng } from './rng';
import { KEEPERS, SHOOTERS } from './roster';
import { idleInput, KickSim } from './session';
import { zoneIndex } from './stats';
import { DIFFICULTIES } from './difficulty';
import { noHabits, play } from './testkit';
import type { KickResult, Technique } from './types';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const sim = (i: number, human: 'shooter' | 'keeper' | null, extra: { technique?: Technique; shooter?: number; keeper?: number; difficulty?: 'pro' | 'world' } = {}) => new KickSim({
  world, cfg: DIFFICULTIES[extra.difficulty ?? 'world'], seed: i * 7919 + 13, habits: noHabits, pressure: 0, human, playerFoot: 'right', technique: extra.technique ?? null,
  shooter: SHOOTERS[extra.shooter ?? i % SHOOTERS.length]!, keeper: KEEPERS[extra.keeper ?? Math.floor(i / 8) % KEEPERS.length]!,
});

describe('CPU penalties look like professional ones', () => {
  it('goal rate, corners and pace stay close to 1026 real kicks', () => {
    const n = 192, rows: { r: KickResult; left: boolean }[] = [];
    for (let i = 0; i < n; i++) { const s = sim(i, null); rows.push({ r: play(s, idleInput), left: s.o.shooter.foot === 'left' }); }
    const goals = rows.filter((x) => x.r.outcome === 'goal');
    expect(Math.abs(goals.length / n - REAL.goal)).toBeLessThan(0.1);
    const share = [0, 0, 0, 0, 0, 0];
    for (const { r, left } of rows) { const p = r.crossing ?? r.target; share[zoneIndex({ x: left ? -p.x : p.x, y: p.y })]! += 1 / n; }
    share.forEach((v, i) => expect(Math.abs(v - REAL.zones[i]!), `zone ${i}`).toBeLessThan(0.09));
    const speed = goals.map((x) => x.r.speed * 0.94).sort((a, b) => a - b);
    expect(Math.abs(speed[speed.length >> 1]! - REAL.speed[2])).toBeLessThan(2.5);
  });
});

describe('every kick is its own kick', () => {
  it('reaches the chosen spot, whatever the spin or wobble', () => {
    for (const foot of ['right', 'left'] as const) for (const t of TECHNIQUE_ORDER) for (const x of [-2.9, 0, 2.9]) {
      const l = launch(t, { x, y: 1 }, t === 'panenka' ? 12.5 : 21, foot, 0.8, 0, new Rng(5)), c = predictCrossing(BALL_SPOT, l.vel, l.spin, 0, t === 'low', l.wobble)!;
      expect(Math.abs(c.x - x), t).toBeLessThan(0.02);
      if (t === 'low') expect(c.y).toBeLessThan(0.35); else expect(Math.abs(c.y - 1), t).toBeLessThan(0.02);
    }
  });
  it('curl bends away from the straight line, the outside of the boot bends the other way, a knuckleball does not spin', () => {
    const start = (t: Technique, foot: 'right' | 'left') => { const l = launch(t, { x: 0, y: 1 }, 21, foot, 0.8, 0, new Rng(5)); return l.vel.x; };
    expect(start('curl', 'right')).toBeGreaterThan(1); expect(start('curl', 'left')).toBeLessThan(-1); expect(start('outside', 'right')).toBeLessThan(-0.8);
    const k = launch('knuckle', { x: 0, y: 1 }, 24, 'right', 0.8, 0, new Rng(5));
    expect(Math.hypot(k.spin.x, k.spin.y, k.spin.z)).toBe(0); expect(k.wobble).not.toBeNull(); expect(k.slippery).toBe(true);
  });
  it('the player may change kick and run-up until the first step, then no more', () => {
    const s = sim(1, 'shooter');
    for (const t of TECHNIQUE_ORDER) for (const r of RUN_UP_ORDER) expect(s.choose(t, r)).toBe(true);
    s.step({ ...idleInput(), start: true }); expect(s.phase).toBe('runup'); expect(s.choose('inside', 'normal')).toBe(false); expect(s.technique).toBe('panenka');
  });
});

describe('opponents differ', () => {
  it('each shooter has a favourite kick of its own and professional-looking corners overall', () => {
    const mean = REAL.zones.map((_, i) => SHOOTERS.reduce((a, s) => a + s.zones[i]! / s.zones.reduce((x, y) => x + y, 0), 0) / SHOOTERS.length);
    mean.forEach((v, i) => expect(Math.abs(v - REAL.zones[i]!), `zone ${i}`).toBeLessThan(0.05));
    expect(zonesFor([1, 2, 3, 4, 5, 6], 'left')).toEqual([3, 2, 1, 6, 5, 4]);
    expect(new Set(SHOOTERS.map((s) => s.tag.ja)).size).toBe(SHOOTERS.length); expect(new Set(KEEPERS.map((k) => k.tag.ja)).size).toBe(KEEPERS.length);
  });
  it('the late keeper waits, the giant goes early, the wall stays more than anyone', () => {
    const log = (id: string) => { const k = KEEPERS.findIndex((x) => x.id === id); let at = 0, stay = 0; for (let i = 0; i < 20; i++) { const s = sim(i, null, { keeper: k }), r = play(s, idleInput); at += r.keeperCommitAt! / 20; if (s.keeper.dive!.dir === 0) stay++; } return { at, stay }; };
    const seo = log('seo'), brandt = log('brandt'), holm = log('holm');
    expect(seo.at).toBeGreaterThan(brandt.at + 0.12); expect(holm.stay).toBeGreaterThan(seo.stay + 3); expect(holm.stay).toBeGreaterThan(brandt.stay + 3);
  });
  it('a fake step fools some takers into the side it leaves open, and never after their lock', () => {
    let fooled = 0; const n = 30, waiter = SHOOTERS.findIndex((s) => s.id === 'nyberg');
    for (let i = 0; i < n; i++) {
      const s = sim(i, 'keeper', { shooter: waiter, difficulty: 'pro' }), r = play(s, (x) => ({ ...idleInput(), feint: x.t > -0.95 && x.t < -0.94 ? 1 : 0 })), l = r.decisions.find((d) => d.by === 'shooter')!;
      if (l.strategy === 'baited') { fooled++; expect(l.target.x).toBeLessThan(0.2); }
      expect(l.newestObservation).toBeLessThanOrEqual(l.lockedAt - l.reactionDelay + 1e-6);
    }
    expect(fooled).toBeGreaterThan(n * 0.3); expect(fooled).toBeLessThan(n * 0.95);
  });
});
