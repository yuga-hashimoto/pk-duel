import { describe, expect, it } from 'vitest';
import { cardOf, membersOf, squadStrength, STARTERS, validSquad, type Squad } from './cards';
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
  it('rebuilds a team that is your own with others about as strong', () => {
    // newcomers, and a strong team of four and five stars as met in the arena
    const strong: Squad = { keeper: 'gran', takers: ['nefer', 'elsol', 'astra', 'tsurugi', 'raigo'] };
    for (const [mine, level] of [[STARTERS, 1], [STARTERS, 4], [strong, 3], [rich, 10]] as const) {
      const levels = Object.fromEntries(membersOf(mine).map((id) => [id, level])), met = new Set<string>();
      for (let seed = 0; seed < 40; seed++) {
        const rng = new Rng(seed), t = withoutMine({ squad: mine, levels }, mine, () => rng.next());
        expect(validSquad(t.squad, t.levels)).toBe(true);
        for (const id of membersOf(t.squad)) { expect(membersOf(mine)).not.toContain(id); met.add(id); }
        expect(Math.abs(squadStrength(t.squad, t.levels) - squadStrength(mine, levels)), `level ${level}`).toBeLessThanOrEqual(5);
      }
      expect(met.size, `level ${level}`).toBeGreaterThanOrEqual(8); // few cards are as weak as a newcomer's
    }
  });
  it('leaves a team alone that shares nobody with you', () => {
    const levels = Object.fromEntries(membersOf(rich).map((id) => [id, 3]));
    expect(withoutMine({ squad: rich, levels }, STARTERS, Math.random)).toEqual({ squad: rich, levels });
  });
});
