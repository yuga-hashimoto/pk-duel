import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DT } from '../constants';
import { EMOTES } from '../duel/protocol';
import { createPose, Fk, scalePose } from '../pose';
import { BONES } from '../rig';
import type { BoneName, Pose } from '../types';
import { KeeperMotion } from './keeperMotion';
import { canGesture, reactionPose } from './reactionMotion';
import { ShooterMotion } from './shooterMotion';

const taker = () => { const m = new ShooterMotion({ foot: 'right', duration: 2.1, angle: 0.5, stutters: [], bounce: 0.5, tell: 1, tellLead: 0.45, deception: { fakeX: 0, gaze: 0, shoulders: 0 } }); m.step(DT, { aim: { x: 0, y: 1 }, power: 0.8, technique: 'inside' }, true); return m; };
const keeper = () => { const k = new KeeperMotion(); for (let i = 0; i < 120; i++) k.step(DT, -3 + i * DT, null); return k; };
const fk = new Fk();
const joints = (p: Pose) => { fk.update(p); return Object.fromEntries(BONES.map((b) => [b.name, fk.pos[b.name].clone()])) as Record<BoneName, Vector3>; };
const all = EMOTES.map((_, i) => i);

describe('gestures', () => {
  const people = (): [string, Pose][] => [['taker', taker().pose], ['keeper', keeper().pose]];
  it('leave the feet on the grass where they were', () => {
    for (const [who, base] of people()) for (const i of all) for (const t of [0.3, 0.9, 1.6]) {
      const was = joints(base), now = joints(reactionPose(i, t, base, createPose()));
      for (const f of ['footL', 'footR'] as const) expect(now[f].distanceTo(was[f]), `${who} ${i} ${t}`).toBeLessThan(0.03);
    }
  });
  it('use the hands, each in its own way, without putting them through the head', () => {
    for (const [who, base] of people()) {
      const shapes = all.map((i) => joints(reactionPose(i, 0.9, base, createPose())));
      for (const i of all) {
        const j = shapes[i]!, was = joints(base);
        expect(Math.max(j.handL.distanceTo(was.handL), j.handR.distanceTo(was.handR)), `${who} ${i}`).toBeGreaterThan(0.2);
        for (const h of ['handL', 'handR'] as const) expect(j[h].distanceTo(j.head), `${who} ${i} ${h}`).toBeGreaterThan(0.11);
        for (const k of all) if (k > i) expect(j.handL.distanceTo(shapes[k]!.handL) + j.handR.distanceTo(shapes[k]!.handR), `${i}/${k}`).toBeGreaterThan(0.15);
      }
    }
  });
  it('move while they last', () => {
    const base = taker().pose, at = (i: number, t: number) => joints(reactionPose(i, t, base, createPose()));
    for (const i of all) {
      const a = at(i, 0.6), moved = [0.68, 0.76, 0.84, 0.92].map((t) => at(i, t)).map((b) => a.handL.distanceTo(b.handL) + a.handR.distanceTo(b.handR) + a.head.distanceTo(b.head));
      expect(Math.max(...moved), `${i}`).toBeGreaterThan(0.02);
    }
  });
  it('work for tall and short people where they stand', () => {
    for (const s of [0.9, 1.12]) {
      const base = scalePose(keeper().pose, s, 0), was = joints(base), out = reactionPose(2, 0.9, base, createPose()), now = joints(out);
      expect(out.scale).toBe(s); expect(now.footL.distanceTo(was.footL)).toBeLessThan(0.04); expect(now.hips.x).toBeCloseTo(was.hips.x, 2); expect(now.hips.z).toBeCloseTo(was.hips.z, 2);
    }
  });
  it('are only for somebody on their feet', () => {
    expect(canGesture(taker().pose)).toBe(true); expect(canGesture(keeper().pose)).toBe(true);
    const lying = createPose(); lying.root = [1, 0.25, 0]; lying.rot.hips = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    expect(canGesture(lying)).toBe(false);
  });
});
