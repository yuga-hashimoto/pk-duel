import { describe, expect, it } from 'vitest';
import { cardOf, CARDS, figuresOf, GOALIES, MAX_FIGURE, MAX_LEVEL, membersOf, ofRarity, PER_LEVEL, squadStrength, STARTER_CARDS, STARTERS, strengthOf, TAKERS, validSquad } from '.';

describe('cards', () => {
  it('are unique, complete and in both languages', () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(60); expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    expect(new Set(CARDS.map((c) => c.profile.name.ja)).size).toBe(CARDS.length); expect(new Set(CARDS.map((c) => c.profile.name.en)).size).toBe(CARDS.length);
    for (const c of CARDS) {
      expect(c.profile.id).toBe(c.id); expect(c.figures).toHaveLength(6); for (const f of c.figures) { expect(f).toBeGreaterThanOrEqual(50); expect(f).toBeLessThanOrEqual(99); }
      for (const t of [c.profile.name, c.profile.tag, c.profile.note, c.profile.hint]) { expect(t.ja.length).toBeGreaterThan(1); expect(t.en).toMatch(/^[ -~]+$/); }
      expect(c.profile.tag.ja.length, c.id).toBeLessThanOrEqual(16);
      if (c.kind === 'taker') { expect(c.profile.zones.reduce((a, b) => a + b)).toBeCloseTo(1); expect(Object.keys(c.profile.kicks), c.id).toContain(c.signature); }
    }
  });
  it('exist in every rarity on both sides, and rarer ones are stronger', () => {
    let last = 0;
    for (const r of [1, 2, 3, 4, 5] as const) {
      expect(TAKERS.some((c) => c.rarity === r)).toBe(true); expect(GOALIES.some((c) => c.rarity === r)).toBe(true);
      const s = ofRarity(r).map((c) => strengthOf(c, 1)), mean = s.reduce((a, b) => a + b) / s.length;
      expect(mean).toBeGreaterThan(last + 3); last = mean;
    }
  });
  it('grow with every level up to the last, whatever is printed on them', () => {
    for (const c of CARDS) for (let l = 2; l <= MAX_LEVEL; l++) expect(strengthOf(c, l)).toBe(strengthOf(c, l - 1) + PER_LEVEL);
    const c = cardOf('ryuga')!; expect(figuresOf(c, 3)[1]).toBe(c.figures[1] + 2 * PER_LEVEL); expect(figuresOf(c, 99)).toEqual(figuresOf(c, MAX_LEVEL)); expect(Math.max(...CARDS.flatMap((x) => figuresOf(x, MAX_LEVEL)))).toBeLessThanOrEqual(MAX_FIGURE);
  });
});

describe('squads', () => {
  it('the starting six are owned and valid', () => {
    expect(validSquad(STARTERS, STARTER_CARDS)).toBe(true); expect(membersOf(STARTERS)).toHaveLength(6); expect(squadStrength(STARTERS, STARTER_CARDS)).toBeGreaterThan(55);
    for (const id of membersOf(STARTERS)) expect(cardOf(id)!.rarity).toBe(1);
  });
  it('refuse cards that are not owned, doubles, wrong positions and rubbish', () => {
    const t = STARTERS.takers;
    for (const bad of [null, 5, {}, { keeper: 'ashura', takers: t }, { keeper: 'mizuno', takers: t.slice(1) }, { keeper: 'mizuno', takers: [t[0], t[0], t[1], t[2], t[3]] }, { keeper: 'draven', takers: t }, { keeper: 'mizuno', takers: [...t.slice(1), 'mizuno'] }, { keeper: 'constructor', takers: t }, { keeper: 'mizuno', takers: [...t.slice(1), 7] }])
      expect(validSquad(bad, STARTER_CARDS), JSON.stringify(bad)).toBe(false);
  });
});
