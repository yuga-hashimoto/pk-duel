import { describe, expect, it } from 'vitest';
import { cardOf, CARDS, STARTER_CARDS } from './cards';
import { advanceGoals, dayOf, draw, featuredOf, gain, goalsOf, ODDS, PITY, REFUND, REWARD, seasonEnd, seasonOf, weekOf } from './economy';
import { Rng } from './rng';

const rng = (s: number) => { const r = new Rng(s); return () => r.next(); };
const stars = (id: string) => cardOf(id)!.rarity;

describe('draws', () => {
  it('follow the published odds', () => {
    expect(Object.values(ODDS).reduce((a, b) => a + b)).toBe(100);
    const n = 200_000, count: Record<number, number> = {}, random = rng(1); let featured = 0;
    // pity 0 every time: this measures the odds alone
    for (let i = 0; i < n; i++) { const c = draw({ pity: 0, owned: {} }, 1, 3, random).cards[0]!; count[stars(c.id)] = (count[stars(c.id)] ?? 0) + 1; if (c.id === featuredOf(3).id) featured++; }
    for (const r of [1, 2, 3, 4, 5] as const) expect(Math.abs((count[r]! / n) * 100 - ODDS[r]), `${r} stars`).toBeLessThan(0.4);
    expect(featured / count[5]!).toBeGreaterThan(0.45); expect(featured / count[5]!).toBeLessThan(0.55);
  });
  it('bring a five-star card at the latest with draw 80 and then count anew', () => {
    const never = () => 0; let s = { pity: 0, owned: {} as Record<string, number> }, at = 0;
    for (let i = 1; i <= PITY; i++) { const r = draw(s, 1, 0, never); s = r; if (stars(r.cards[0]!.id) === 5) { at = i; break; } }
    expect(at).toBe(PITY); expect(s.pity).toBe(0);
    let gap = 0, worst = 0, state = { pity: 0, owned: {} as Record<string, number> }; const random = rng(9);
    for (let i = 0; i < 4000; i++) { const r = draw(state, 10, 1, random); state = r; for (const c of r.cards) { gap++; if (stars(c.id) === 5) { worst = Math.max(worst, gap); gap = 0; } } }
    expect(worst).toBeLessThanOrEqual(PITY);
  });
  it('of ten always hold three stars or better', () => { const random = rng(4); for (let i = 0; i < 500; i++) expect(Math.max(...draw({ pity: 0, owned: {} }, 10, 2, random).cards.map((c) => stars(c.id)))).toBeGreaterThanOrEqual(3); });
  it('raise the level of doubles and pay coins once it is full', () => {
    let o = STARTER_CARDS as Record<string, number>; expect(gain(o, 'zero').drawn).toEqual({ id: 'zero', isNew: true, level: 1, coins: 0 });
    for (const level of [2, 3, 4, 5]) { const g = gain(o, 'sato'); o = g.owned; expect(g.drawn).toEqual({ id: 'sato', isNew: false, level, coins: 0 }); }
    expect(gain(o, 'sato').drawn).toEqual({ id: 'sato', isNew: false, level: 5, coins: REFUND[1] }); expect(STARTER_CARDS.sato).toBe(1);
  });
  it('can bring every card there is', () => { const seen = new Set<string>(), random = rng(7); let s = { pity: 0, owned: {} as Record<string, number> }; for (let i = 0; i < 900; i++) { const r = draw(s, 10, i, random); s = r; r.cards.forEach((c) => seen.add(c.id)); } expect(seen.size).toBe(CARDS.length); });
});

describe('calendar', () => {
  it('turns at midnight in Japan', () => {
    const before = Date.parse('2026-12-31T14:59:59Z'), after = Date.parse('2026-12-31T15:00:00Z');
    expect(dayOf(after)).toBe(dayOf(before) + 1); expect([seasonOf(before), seasonOf(after)]).toEqual(['2026-12', '2027-01']); expect(seasonEnd(before)).toBe(after);
    expect(weekOf(Date.parse('2026-12-27T14:59:00Z')) + 1).toBe(weekOf(Date.parse('2026-12-27T15:01:00Z'))); // Sunday to Monday
  });
});

describe('daily goals', () => {
  it('are three different ones each day', () => { for (let d = 20000; d < 20060; d++) { const g = goalsOf(d); expect(new Set(g.map((x) => x.kind)).size).toBe(3); expect(g.every((x) => x.have === 0)).toBe(true); } });
  it('pay once, when they are reached', () => {
    const g = [{ kind: 'goals', need: 5, have: 3 }, { kind: 'wins', need: 1, have: 0 }] as const, a = advanceGoals(g, { goals: 4, wins: 0 });
    expect(a.goals[0]!.have).toBe(5); expect(a.coins).toBe(REWARD.goal); expect(advanceGoals(a.goals, { goals: 4 }).coins).toBe(0);
  });
});
