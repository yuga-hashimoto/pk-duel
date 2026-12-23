import { beforeAll, describe, expect, it } from 'vitest';
import { Bot } from './ai/bots';
import { SHOOTER_LOCK } from './ai/shooterAI';
import { DIFFICULTIES, DIFFICULTY_ORDER } from './difficulty';
import { idleInput } from './session';
import { makeSim, play, speedOf } from './testkit';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

describe('fairness: no after-the-fact decisions', () => {
  it('every CPU decision uses only what was visible before its reaction delay', () => {
    for (const d of DIFFICULTY_ORDER) for (let i = 0; i < 6; i++) {
      const b = new Bot('observer', i, speedOf(d)), human = i % 2 ? 'keeper' as const : 'shooter' as const, r = play(makeSim(world, d, i, human), (s) => b.input(s));
      for (const l of r.decisions) { expect(l.newestObservation).toBeLessThanOrEqual(l.lockedAt - l.reactionDelay + 1e-6); expect(l.reactionDelay).toBeGreaterThanOrEqual(0.18); }
    }
  });
  it('a CPU keeper cannot react to an aim changed inside its reaction time', () => {
    // Your body gives away a flick, but only after the keeper's own delay.
    for (let i = 0; i < 12; i++) {
      const run = (flick: number) => {
        const s = makeSim(world, 'legend', i, 'shooter'); let lock = 0, target = 0;
        for (let g = 0; !s.result && g < 900; g++) {
          const dive = s.keeper.dive; if (dive && !lock) { lock = dive.start; target = dive.target.x; }
          s.step({ ...idleInput(), start: true, shot: s.t >= flick ? { technique: 'inside', aim: { x: 2.8, y: 0.6 }, power: 0.7, curl: 0 } : null });
        }
        return { lock, target };
      };
      const a = run(-0.03);
      if (!a.lock) continue;
      const b = run(a.lock - DIFFICULTIES.legend.reaction + 0.01);
      expect(b).toEqual(a);
    }
  });
  it('a CPU shooter never changes sides after its lock, whatever the keeper does', () => {
    for (let i = 0; i < 12; i++) {
      const aim = (dive: number | null) => { const r = play(makeSim(world, 'legend', i, 'keeper'), (s) => ({ ...idleInput(), dive: dive !== null && s.t > SHOOTER_LOCK - 0.15 ? { x: dive, y: 0.5 } : null })); return r.decisions.find((l) => l.by === 'shooter')!.target; };
      expect(aim(-2.8)).toEqual(aim(2.8));
      expect(aim(2.8)).toEqual(aim(null));
    }
  });
  it('is fully repeatable from seed and inputs', () => {
    const once = () => { const b = new Bot('observer', 3); return play(makeSim(world, 'pro', 4, 'shooter'), (s) => b.input(s)); };
    expect(once()).toEqual(once());
  });
});
