import { describe, expect, it } from 'vitest';
import { cardOf, membersOf, STARTERS, validSquad, type Squad } from './cards';
import { CPU_STARS, cpuPool, standIn, withoutMine } from './cpu';
import { Rng } from './rng';
import { DIFFICULTY_ORDER } from './difficulty';

const rich: Squad = { keeper: 'kerberos', takers: ['suzaku', 'ryuga', 'zero', 'astra', 'raigo'] };

describe('who the CPU sends out', () => {
  it('has many to choose from on every difficulty, none of them yours', () => {
    for (const mine of [STARTERS, rich]) for (const d of DIFFICULTY_ORDER) for (const kind of ['keeper', 'taker'] as const) {
      const pool = cpuPool(kind, d, mine), [low, high] = CPU_STARS[d];
      expect(pool.length, `${d} ${kind}`).toBeGreaterThanOrEqual(8);
      for (const id of pool) { const c = cardOf(id)!; expect(c.kind).toBe(kind); expect(c.rarity >= low && c.rarity <= high).toBe(true); expect(membersOf(mine)).not.toContain(id); }
    }
  });
  it('replaces only somebody who is yours', () => {
    expect(standIn('silva', new Set(['mizuno']))).toBe('silva');
    const next = cardOf(standIn('silva', new Set(['silva'])))!;
    expect(next.id).not.toBe('silva'); expect(next.kind).toBe('keeper'); expect(next.rarity).toBe(2);
  });
  it('rebuilds a team that is your own, without making it much stronger', () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = new Rng(seed), t = withoutMine({ squad: STARTERS, levels: Object.fromEntries(membersOf(STARTERS).map((id) => [id, 4])) }, STARTERS, () => rng.next());
      expect(validSquad(t.squad, t.levels)).toBe(true);
      for (const id of membersOf(t.squad)) { expect(membersOf(STARTERS)).not.toContain(id); expect(cardOf(id)!.rarity).toBeLessThanOrEqual(2); expect(t.levels[id]).toBe(cardOf(id)!.rarity === 1 ? 4 : 1); }
    }
  });
  it('leaves a team alone that shares nobody with you', () => {
    const levels = Object.fromEntries(membersOf(rich).map((id) => [id, 3]));
    expect(withoutMine({ squad: rich, levels }, STARTERS, Math.random)).toEqual({ squad: rich, levels });
  });
});
