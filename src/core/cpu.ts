import { cardOf, GOALIES, membersOf, TAKERS, type Card, type Owned, type Rarity, type Squad } from './cards';
import type { Difficulty } from './types';

/* Who the CPU sends out. The one rule: never somebody who plays for you, so you do not meet yourself. */

/** Stars of the cards that the CPU draws from in a match without a connection: the harder, the rarer. */
export const CPU_STARS: Readonly<Record<Difficulty, readonly [Rarity, Rarity]>> = {
  beginner: [1, 2], amateur: [1, 3], pro: [2, 4], world: [2, 5], legend: [3, 5],
};
const deck = (kind: Card['kind']): readonly Card[] => (kind === 'keeper' ? GOALIES : TAKERS);

export function cpuPool(kind: Card['kind'], difficulty: Difficulty, mine: Squad): string[] {
  const [low, high] = CPU_STARS[difficulty], taken = new Set(membersOf(mine));
  return deck(kind).filter((c) => c.rarity >= low && c.rarity <= high && !taken.has(c.id)).map((c) => c.id);
}

/** `id`, or when that one is taken, a card of the same kind with stars as close as there are. */
export function standIn(id: string, taken: ReadonlySet<string>, random: () => number = () => 0): string {
  const card = cardOf(id); if (!card || !taken.has(id)) return id;
  const free = deck(card.kind).filter((c) => !taken.has(c.id)), gap = (c: Card) => Math.abs(c.rarity - card.rarity), best = Math.min(...free.map(gap));
  const near = free.filter((c) => gap(c) === best);
  return near[Math.floor(random() * near.length)]?.id ?? id;
}

/** A team for the CPU with nobody of yours in it. Whoever comes in with more stars comes in at a lower level. */
export function withoutMine(team: { squad: Squad; levels: Owned }, mine: Squad, random: () => number): { squad: Squad; levels: Owned } {
  const yours = new Set(membersOf(mine)), taken = new Set([...yours, ...membersOf(team.squad)]), levels: Record<string, number> = {};
  const swap = (id: string): string => {
    const next = yours.has(id) ? standIn(id, taken, random) : id, more = Math.max(0, cardOf(next)!.rarity - cardOf(id)!.rarity);
    taken.add(next); levels[next] = Math.max(1, (team.levels[id] ?? 1) - 3 * more);
    return next;
  };
  return { squad: { keeper: swap(team.squad.keeper), takers: team.squad.takers.map(swap) }, levels };
}
