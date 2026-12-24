import { describe, expect, it } from 'vitest';
import { change, FLOOR, newSeason, progress, tierOf, TIERS } from './rating';

describe('rating', () => {
  it('moves more for a surprise, and little against the CPU', () => {
    expect(change(1000, 1000, true, 50, false)).toBe(16); expect(change(1000, 1000, false, 50, false)).toBe(-16);
    expect(change(1000, 1400, true, 50, false)).toBeGreaterThan(28); expect(change(1400, 1000, true, 50, false)).toBeLessThan(5);
    expect(change(1000, 1000, true, 3, false)).toBe(24); expect(change(1000, 1000, true, 50, true)).toBe(5);
  });
  it('always moves, and never below the floor', () => { expect(change(2600, 400, true, 90, true)).toBe(1); expect(change(FLOOR, 1500, false, 90, false)).toBeCloseTo(0); expect(change(FLOOR + 3, FLOOR, false, 90, false)).toBe(-3); });
  it('has tiers without gaps', () => {
    expect(tierOf(0).id).toBe('bronze'); expect(tierOf(1099).id).toBe('bronze'); expect(tierOf(1100).id).toBe('silver'); expect(tierOf(5000).id).toBe('legend');
    TIERS.reduce((a, b) => { expect(b.from).toBeGreaterThan(a.from); expect(b.prize).toBeGreaterThan(a.prize); return b; });
    expect(progress(1175)).toBeCloseTo(0.5); expect(progress(1000)).toBeCloseTo(0.5); expect(progress(400)).toBe(0); expect(progress(1800)).toBe(1);
  });
  it('comes halfway back in a new season', () => { expect(newSeason(1600)).toBe(1300); expect(newSeason(800)).toBe(900); });
});
