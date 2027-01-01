import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CARDS, goalieSkill, type KeeperCard } from './cards';
import { DT } from './constants';
import { DUEL, HEAVY } from './duel/timeline';
import { TECHNIQUE_ORDER } from './kick';
import { KeeperMotion } from './motion/keeperMotion';
import { Fk } from './pose';
import { BONES } from './rig';
import { Rng } from './rng';
import { KEEPERS, SHOOTERS } from './roster';
import { idleInput, KickSim } from './session';
import { noHabits, play, SIM_TIMEOUT } from './testkit';
import type { Technique, Vec2 } from './types';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const GOALIES = CARDS.filter((c): c is KeeperCard => c.kind === 'keeper');

/** A ball that goes exactly where it is aimed, against a person with this card who does nothing, or dives like this. */
function facing(i: number, technique: Technique, aim: Vec2, power: number, dive: { at: number; to: Vec2 } | null = null) {
  const s = new KickSim({ world, cfg: { ...DUEL, errorScale: 0 }, seed: i * 77 + 5, habits: noHabits, pressure: 0, shooter: SHOOTERS[0]!, keeper: KEEPERS[0]!, human: 'both', playerFoot: i % 2 ? 'right' : 'left', hold: true, heavy: HEAVY, skill: { keeper: goalieSkill(GOALIES[i % GOALIES.length]!, 1) } });
  s.begin(); return { s, r: play(s, () => ({ ...idleInput(), shot: s.t > -0.2 ? { technique, aim, power, curl: 0 } : null, dive: dive && s.t > dive.at ? dive.to : null })) };
}

describe('a ball straight at the keeper', () => {
  it('is saved without doing anything, whatever the kick, the pace, the height and the card; a tap does no harm', () => {
    const rng = new Rng(9), through: string[] = [];
    for (let i = 0; i < 280; i++) {
      const technique = TECHNIQUE_ORDER[i % 7]!, x = rng.range(-0.8, 0.8), y = technique === 'low' ? 0.15 : rng.range(0.15, 2.35), power = rng.range(0, 1), tap = rng.range(-0.35, 0.1);
      const { r } = facing(i, technique, { x, y }, power, i % 3 ? null : { at: tap, to: { x: 0, y: 1 } });
      if (r.outcome !== 'saved') through.push(`${i} ${technique} ${x.toFixed(2)} ${y.toFixed(2)} ${r.speed.toFixed(0)} m/s: ${r.outcome}`);
    }
    expect(through).toEqual([]);
  }, SIM_TIMEOUT);
  it('goes in when the keeper has thrown himself to a corner, and so does a ball he would have to dive for', () => {
    for (let i = 0; i < 12; i++) {
      expect(facing(i, 'panenka', { x: 0, y: 1 }, 0.5, { at: -0.25, to: { x: i % 2 ? 3 : -3, y: 0.6 } }).r.outcome).toBe('goal');
      expect(facing(i, 'instep', { x: i % 2 ? 2.6 : -2.6, y: 0.6 }, 0.7).r.outcome).toBe('goal');
    }
  }, SIM_TIMEOUT);
  it('is met without a pop, from the stance as well as out of a block', () => {
    const fk = new Fk(), snap = (k: KeeperMotion) => { fk.update(k.pose); return new Map(BONES.map((b) => [b.name, fk.pos[b.name].clone()] as const)); };
    for (const [x, y] of [[0, 0.2], [0.7, 0.2], [-0.7, 1.1], [0.1, 2.2], [-0.4, 0.6]] as const) for (const tapped of [false, true]) for (const flight of [0.38, 0.55, 0.9]) {
      const k = new KeeperMotion(); let t = -0.5; k.step(DT, t, null); if (tapped) k.commit({ x: 0, y: 1 }, { load: 0.1, tell: 1 });
      while (t < 0) { t += DT; k.step(DT, t, null); }
      expect(k.meet({ x, y }, flight)).toBe(true); let last = snap(k), near = 9;
      while (t < 2.5) {
        t += DT; k.step(DT, t, null); const now = snap(k), at = `(${x},${y}) ${tapped} ${flight} ${t.toFixed(3)}`;
        for (const [n, p] of now) { expect(p.distanceTo(last.get(n)!), `${n} ${at}`).toBeLessThan(0.17); expect(p.y, `${n} ${at}`).toBeGreaterThan(-0.02); }
        if (Math.abs(t - flight) < 0.02) for (const s of ['L', 'R'] as const) near = Math.min(near, fk.point(`hand${s}`, s === 'L' ? 0.09 : -0.09, 0, 0, new Vector3()).setZ(0).distanceTo(new Vector3(x, y, 0)));
        last = now;
      }
      expect(near, `(${x},${y}) ${tapped} ${flight}`).toBeLessThan(0.3);
    }
  });
  it('no longer concerns him once he is in the air for a corner, nor when it goes wide of him', () => {
    const k = new KeeperMotion(); k.step(DT, -0.5, null); expect(k.meet({ x: 1.6, y: 1 }, 0.4)).toBe(false); expect(k.dive).toBeNull();
    k.commit({ x: 3, y: 1 }, { load: 0.16, tell: 1 }); expect(k.meet({ x: 0, y: 1 }, 0.4)).toBe(false); expect(k.dive!.target.x).toBe(3);
  });
});

describe('every kick', () => {
  it('gets as far as the goal in good time, however softly it was drawn', () => {
    for (const [i, technique] of TECHNIQUE_ORDER.entries()) for (const power of [0, 0.05, 0.3]) for (const y of [0.15, 1.2]) {
      const { s, r } = facing(i, technique, { x: i % 2 ? 2.9 : -2.9, y }, power), at = `${technique} ${power} ${y}`;
      expect(r.crossing, at).not.toBeNull(); expect(r.speed, at).toBeGreaterThanOrEqual(technique === 'low' ? 8 : 10); expect(s.t, at).toBeLessThan(technique === 'low' ? 2.6 : 1.6);
    }
  }, SIM_TIMEOUT);
});
