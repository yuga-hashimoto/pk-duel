import { Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../core/cards';
import { KEEPERS, SHOOTERS } from '../core/roster';
import { azimuthAt, azimuthOf, beardMask, columnOf, EYE, faceOf, HEAD_H, HEAD_Y0, hairLift, hairMask, jawWeight, MOUTH, NECK, skull } from './face';
import { buildHair } from './hair';
import { hash } from './noise';

const LOOKS = [...SHOOTERS, ...KEEPERS, ...CARDS.map((c) => c.profile)].map((p) => p.look);

describe('faces', () => {
  it('every head has human measures, with the nose as its most forward point', () => {
    for (const l of LOOKS) {
      const F = faceOf(l), at = (a: number, f: number) => skull(a, f, F); let front = new Vector3(0, 0, -1), wide = 0;
      // The 250-card catalog multiplies this dense grid into millions of assertions.
      // Keep every sample and fail at the exact vertex, without creating a matcher per coordinate.
      for (let f = 0.04; f < 1; f += 0.02) for (let a = -Math.PI; a < Math.PI; a += 0.05) {
        const p = at(a, f);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))
          throw new Error(`Non-finite skull vertex at a=${a}, f=${f}, look=${JSON.stringify(l)}: ${p.toArray()}`);
        if (p.z > front.z) front = p.clone();
        wide = Math.max(wide, Math.abs(p.x) * 2);
      }
      expect(wide).toBeGreaterThan(0.13); expect(wide).toBeLessThan(0.18);
      expect(Math.abs(front.x)).toBeLessThan(0.012); const f = (front.y - HEAD_Y0) / HEAD_H; expect(f).toBeGreaterThan(MOUTH); expect(f).toBeLessThan(EYE.f);
    }
  });
  it('people differ, and the same person always looks the same', () => {
    const all = new Set(LOOKS.map((l) => JSON.stringify(faceOf(l)))); expect(all.size).toBeGreaterThan(LOOKS.length / 4);
    expect(faceOf(LOOKS[0]!)).toEqual(faceOf({ ...LOOKS[0]! })); expect(hash(12.5)).toBe(hash(12.5));
  });
  it('columns of the mesh lie dense on the face and find their way back', () => {
    for (const u of [0.05, 0.3, 0.5, 0.71, 0.95]) expect(columnOf(azimuthOf(u))).toBeCloseTo(u, 3);
    expect(azimuthOf(0.55) - azimuthOf(0.5)).toBeLessThan((azimuthOf(1) - azimuthOf(0.95)) / 1.5); expect(azimuthAt(EYE.x, EYE.f)).toBeCloseTo(-azimuthAt(-EYE.x, EYE.f), 6);
  });
  it('hair stays off the eyes and the beard off the forehead', () => {
    for (const l of LOOKS) {
      for (const s of [-1, 1]) expect(hairMask(l, azimuthAt(s * EYE.x, EYE.f), EYE.f)).toBeLessThan(0.02);
      for (let a = -3; a <= 3; a += 0.25) for (let f = 0.1; f < 1; f += 0.1) { const m = hairMask(l, a, f); expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(1); expect(hairLift(l, a, f)).toBeGreaterThanOrEqual(0); expect(hairLift(l, a, f)).toBeLessThan(0.12); }
    }
    expect(beardMask(0, 0.75)).toBe(0); expect(beardMask(0.5, 0.1)).toBeGreaterThan(0.5);
  });
  it('only what lies below the mouth moves with the jaw', () => {
    expect(jawWeight(0, MOUTH - 0.1)).toBeCloseTo(1, 1); expect(jawWeight(0, MOUTH + 0.01)).toBe(0); expect(jawWeight(Math.PI, 0.1)).toBe(0); expect(jawWeight(0, EYE.f)).toBe(0);
    for (let i = 1; i < NECK.length; i++) expect(NECK[i]![0]).toBeLessThan(NECK[i - 1]![0]);
  });
  it('strands grow in thin shells, within the budget of the high tier', () => {
    for (const l of LOOKS) { const h = buildHair(l, { value: new Vector2() }); if (!h) continue; expect(h.count).toBeLessThanOrEqual(12); expect((h.geometry.index!.count / 3) * h.count).toBeLessThan(50000); for (const v of h.geometry.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true); h.geometry.dispose(); h.material.dispose(); }
  });
});
