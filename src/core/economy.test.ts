import { describe, expect, it } from 'vitest';
import { cardOf, CARDS, MAX_LEVEL, ofRarity, STARTER_CARDS } from './cards';
import { advanceGoals, dayOf, draw, featuredOf, gain, goalsOf, ODDS, PITY, REFUND, REWARD, seasonEnd, seasonOf, weekOf, affordable, cardDue, dayEnd, ROAD, SHELF, shelfOf, trainPrice, trainPriceToMax, stepsAt, STREAK, streakBonus, venueOf, VENUES } from './economy';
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
    for (let level = 2; level <= MAX_LEVEL; level++) { const g = gain(o, 'sato'); o = g.owned; expect(g.drawn).toEqual({ id: 'sato', isNew: false, level, coins: 0 }); }
    expect(gain(o, 'sato').drawn).toEqual({ id: 'sato', isNew: false, level: MAX_LEVEL, coins: REFUND[1] }); expect(STARTER_CARDS.sato).toBe(1);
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

describe('training and the shelf', () => {
  it('asks more for every level and for rarer cards, and nothing is left at the top', () => {
    for (const c of CARDS) { const p = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => trainPrice(c, i + 1)!); expect([...p].sort((a, b) => a - b)).toEqual(p); expect(trainPrice(c, MAX_LEVEL)).toBeNull(); }
    const first = ([1, 2, 3, 4, 5] as const).map((r) => trainPrice(ofRarity(r)[0]!, 1)!); expect(new Set(first).size).toBe(5); expect([...first].sort((a, b) => a - b)).toEqual(first);
  });
  it('shows every card of its three rarities in turn, new ones at midnight in Japan', () => {
    SHELF.forEach(({ stars: s, price }, i) => { const all = ofRarity(s), seen = Array.from({ length: all.length }, (_, d) => shelfOf(20_000 + d)[i]!); expect(new Set(seen.map((x) => x.card.id)).size).toBe(all.length); expect(seen.every((x) => x.price === price && x.card.rarity === s)).toBe(true); });
    const now = Date.parse('2026-12-31T14:00:00Z'); expect(dayEnd(now) - now).toBe(3_600_000); expect(dayOf(dayEnd(now))).toBe(dayOf(now) + 1);
  });
});

describe('stakes and streaks', () => {
  it('offer the dearest place that the purse allows, never dearer than wished', () => {
    expect(affordable(49, 'final')).toBeNull(); expect(affordable(50, 'final')!.id).toBe('street'); expect(affordable(999, 'final')!.id).toBe('arena'); expect(affordable(5000, 'final')!.id).toBe('final'); expect(affordable(4999, 'grand')!.id).toBe('final'); expect(affordable(5000, 'grand')!.id).toBe('grand'); expect(venueOf('grand')).toMatchObject({ stake: 5000, level: 1600 }); expect(affordable(5000, 'street')!.id).toBe('street');
    for (const wish of ['street', 'final'] as const) expect(affordable(0, wish, 3)!.id).toBe('street'); // rookies need nothing, and stay in the street
    expect(venueOf('arena')).toBe(VENUES[1]); for (const x of [undefined, 'moon', 200, null]) expect(venueOf(x)).toBeNull();
  });
  it('pay more for the second win in a row than for the first, but not without end', () => {
    for (const { stake } of VENUES) { const b = Array.from({ length: 12 }, (_, i) => streakBonus(stake, i + 1)); expect(b[0]).toBe(0); expect(b[1]).toBe(stake * STREAK.share); expect([...b].sort((x, y) => x - y)).toEqual(b); expect(Math.max(...b)).toBe(stake); }
    expect([0, 1, 2, 3, 4, 6].map(cardDue)).toEqual([false, false, false, true, false, true]);
  });
});

describe('the road of a season', () => {
  it('gets further with every step and always has a gift', () => {
    ROAD.forEach((r, i) => { expect(r.at).toBeGreaterThan(ROAD[i - 1]?.at ?? 0); expect((r.coins ?? 0) + (r.card ?? 0) + (r.tickets ?? 0)).toBeGreaterThan(0); expect(stepsAt(r.at)).toBe(i + 1); expect(stepsAt(r.at - 1)).toBe(i); }); expect(stepsAt(0)).toBe(0); expect(stepsAt(1e9)).toBe(ROAD.length);
  });
});

it('sums only the remaining single-level training prices, for every card and owned level',()=>{
  for(const card of CARDS)for(let level=1;level<=MAX_LEVEL;level++){
    const expected=Array.from({length:MAX_LEVEL-level},(_,i)=>trainPrice(card,level+i)!).reduce((a,b)=>a+b,0);
    expect(trainPriceToMax(card,level)).toBe(expected);
  }
  expect(trainPriceToMax(ofRarity(5)[0]!,1)).toBe(9000);
  expect(trainPriceToMax(ofRarity(1)[0]!,9)).toBe(450);
});
