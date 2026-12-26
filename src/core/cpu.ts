import { cardOf, GOALIES, MAX_LEVEL, membersOf, strengthOf, TAKERS, type Card, type Owned, type Rarity, type Squad } from './cards';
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

/** The level at which a card comes closest to `strength`. */
const levelFor = (card: Card, strength: number): number => Array.from({ length: MAX_LEVEL }, (_, i) => i + 1)
  .reduce((best, l) => (Math.abs(strengthOf(card, l) - strength) < Math.abs(strengthOf(card, best) - strength) ? l : best));
/** Figures: how far a newcomer to the team may be from the one whose place is taken. */
const CLOSE = 3;

/**
 * A team for the CPU with nobody of yours in it. In the place of each comes somebody about as strong, whatever the stars:
 * the dearest cards are few, and a swap among those alone would bring the same faces again and again.
 */
export function withoutMine(team: { squad: Squad; levels: Owned }, mine: Squad, random: () => number): { squad: Squad; levels: Owned } {
  const yours = new Set(membersOf(mine)), taken = new Set([...yours, ...membersOf(team.squad)]), levels: Record<string, number> = {};
  const swap = (id: string): string => {
    const level = team.levels[id] ?? 1;
    if (!yours.has(id)) { levels[id] = level; return id; }
    const card = cardOf(id)!, strength = strengthOf(card, level);
    const free = deck(card.kind).filter((c) => !taken.has(c.id)).map((c) => { const l = levelFor(c, strength); return { id: c.id, level: l, off: Math.abs(strengthOf(c, l) - strength) }; });
    const limit = Math.max(CLOSE, Math.min(...free.map((c) => c.off))), near = free.filter((c) => c.off <= limit);
    const next = near[Math.floor(random() * near.length)]!;
    taken.add(next.id); levels[next.id] = next.level;
    return next.id;
  };
  return { squad: { keeper: swap(team.squad.keeper), takers: team.squad.takers.map(swap) }, levels };
}
