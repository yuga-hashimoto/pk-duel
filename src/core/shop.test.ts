import { describe, expect, it } from 'vitest';
import { ROAD } from './economy';
import { AD, adKind, nextSeason, overLimit, PASS, prevSeason, productOf, PRODUCTS } from './shop';

describe('what is sold', () => {
  it('knows its products and no others', () => {
    expect(PRODUCTS.map((p) => [p.id, p.yen, p.gems])).toEqual([['pkduel.pass', 800, 0], ['pkduel.gems120', 160, 120], ['pkduel.gems650', 800, 650], ['pkduel.gems1400', 1600, 1400], ['pkduel.gems3000', 3200, 3000]]);
    expect(productOf('pkduel.pass')?.yen).toBe(800);
    for (const x of ['pkduel.gems1', '', null, 3, 'toString']) expect(productOf(x)).toBeNull();
  });
  it('keeps the limits of the young, and asks everybody else once', () => {
    expect(overLimit('u16', 4200, 800)).toBe(false); expect(overLimit('u16', 4201, 800)).toBe(true);
    expect(overLimit('u18', 19200, 800)).toBe(false); expect(overLimit('u18', 19201, 800)).toBe(true);
    expect(overLimit('adult', 1e9, 3200)).toBe(false); expect(overLimit('', 0, 160)).toBe(true);
  });
  it('has a pass gift beside every step of the road', () => { expect(PASS).toHaveLength(ROAD.length); expect(PASS.every((s) => s >= 3)).toBe(true); });
  it('pays two kinds of video, counted apart', () => { expect(AD).toEqual({ coins: { value: 100, perDay: 5 }, draw: { value: 1, perDay: 3 } }); expect(adKind('draw')).toBe('draw'); expect(adKind('toString')).toBeNull(); });
  it('steps through months', () => { expect([nextSeason('2026-12'), prevSeason('2027-01'), nextSeason('2027-09')]).toEqual(['2027-01', '2026-12', '2027-10']); });
});
