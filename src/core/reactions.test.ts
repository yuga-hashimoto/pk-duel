import { describe, expect, it } from 'vitest';
import { EMOTES } from './duel/protocol';
import { cpuAnswer, cpuMood, GESTURE, stepGesture, type Gesture } from './reactions';

const rolls = Array.from({ length: 50 }, (_, i) => i / 50);

describe('what the CPU does', () => {
  it('answers every stamp with a stamp, or lets it pass', () => {
    for (let i = 0; i < EMOTES.length; i++) {
      const all = rolls.map((r) => cpuAnswer(i, () => r));
      expect(all.some((a) => a === null)).toBe(true); expect(all.some((a) => a !== null)).toBe(true);
      for (const a of all) if (a !== null) { expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThan(EMOTES.length); }
    }
  });
  it('is glad and sorry in different ways', () => {
    const of = (glad: boolean) => new Set(rolls.map((r) => cpuMood(glad, () => r)).filter((x) => x !== null));
    const glad = of(true), sorry = of(false);
    expect(glad.size).toBeGreaterThan(0); expect(sorry.size).toBeGreaterThan(0);
    for (const x of glad) expect(sorry.has(x)).toBe(false);
  });
});

describe('when a gesture is seen', () => {
  const asked: Gesture = { i: 0, at: 10, from: null, w: 0 };
  const run = (free: (t: number) => boolean, until: number) => {
    let g: Gesture | null = asked, t = 10; const seen: { t: number; w: number }[] = [];
    while (g && t < until) { g = stepGesture(g, t, 0.05, free(t)); if (g) seen.push({ t, w: g.w }); t += 0.05; }
    return { g, seen };
  };
  it('starts at once when the body is free, swells, and is over after a while', () => {
    const { g, seen } = run(() => true, 20);
    expect(g).toBeNull(); expect(seen[0]!.w).toBeLessThan(0.3); expect(Math.max(...seen.map((s) => s.w))).toBeCloseTo(1, 1);
    expect(seen.at(-1)!.t - 10).toBeCloseTo(GESTURE.length, 0);
  });
  it('waits while the body is busy', () => {
    const { seen } = run((t) => t >= 11, 20);
    expect(seen.filter((s) => s.t < 11).every((s) => s.w === 0)).toBe(true); expect(seen.some((s) => s.w > 0.9)).toBe(true);
  });
  it('gives up when the body stays busy too long', () => {
    const { g, seen } = run(() => false, 20);
    expect(g).toBeNull(); expect(seen.every((s) => s.w === 0)).toBe(true); expect(seen.at(-1)!.t - 10).toBeLessThanOrEqual(GESTURE.patience);
  });
  it('lets go quickly when the body is needed, and does not come back', () => {
    const { g, seen } = run((t) => t < 10.8 || t > 11.4, 20), cut = seen.filter((s) => s.t > 10.8);
    expect(g).toBeNull(); expect(cut.at(-1)!.t).toBeLessThan(10.8 + 0.25);
  });
});
