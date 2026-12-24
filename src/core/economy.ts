import { cardOf, CARDS, MAX_LEVEL, ofRarity, type Card, type Owned, type Rarity } from './cards';

/** Everything about earning and spending. Coins are only ever earned by playing; there is nothing to buy with money. */
export const PRICE = { one: 100, ten: 1000 } as const;
/** chance of each rarity, percent, one to five stars */
export const ODDS: Readonly<Record<Rarity, number>> = { 1: 40, 2: 33, 3: 19, 4: 6.5, 5: 1.5 };
/** The five-star card comes with this draw at the latest. */
export const PITY = 80;
/** The featured card's share of the five-star odds. */
export const FEATURED_SHARE = 0.5;
export const START = { coins: 500, tickets: 1 } as const;
export const REWARD = { win: 120, loss: 50, cpuShare: 0.5, cpuMatch: 20, cpuMatches: 5, visit: 100, goal: 100 } as const;
/** Coins for a copy of a card that is already at the highest level. */
export const REFUND: Readonly<Record<Rarity, number>> = { 1: 10, 2: 20, 3: 60, 4: 250, 5: 1000 };

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Days, weeks and seasons change at midnight in Japan. */
const japan = (now: number) => now + 9 * HOUR;
export const dayOf = (now: number): number => Math.floor(japan(now) / DAY);
/** Weeks start on Monday. */
export const weekOf = (now: number): number => Math.floor((dayOf(now) + 3) / 7);
export const seasonOf = (now: number): string => new Date(japan(now)).toISOString().slice(0, 7);
export const seasonEnd = (now: number): number => { const d = new Date(japan(now)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - 9 * HOUR; };
export const featuredOf = (week: number): Card => { const five = ofRarity(5); return five[((week % five.length) + five.length) % five.length]!; };

export interface Drawn { id: string; isNew: boolean; level: number; /** coins back because the level is full */ coins: number }
export interface DrawState { pity: number; owned: Owned }
export interface DrawResult extends DrawState { cards: readonly Drawn[]; coins: number }

function pickRarity(random: () => number, pity: number, atLeast: Rarity): Rarity {
  if (pity + 1 >= PITY) return 5;
  const pool = ([1, 2, 3, 4, 5] as const).filter((r) => r >= atLeast); let x = random() * pool.reduce((s, r) => s + ODDS[r], 0);
  for (const r of pool) if ((x -= ODDS[r]) < 0) return r;
  return pool[pool.length - 1]!;
}
function pickCard(random: () => number, r: Rarity, week: number): Card {
  const all = ofRarity(r);
  if (r === 5) { const f = featuredOf(week), rest = all.filter((c) => c !== f); return random() < FEATURED_SHARE ? f : rest[Math.floor(random() * rest.length)]!; }
  return all[Math.floor(random() * all.length)]!;
}
export function gain(owned: Owned, id: string): { owned: Owned; drawn: Drawn } {
  const had = owned[id] ?? 0, level = Math.min(MAX_LEVEL, had + 1), coins = had >= MAX_LEVEL ? REFUND[cardOf(id)!.rarity] : 0;
  return { owned: { ...owned, [id]: level }, drawn: { id, isNew: had === 0, level, coins } };
}
/** Draws one or ten cards. Ten always hold a three-star card or better. */
export function draw(state: DrawState, n: 1 | 10, week: number, random: () => number): DrawResult {
  let { pity, owned } = state; const cards: Drawn[] = []; let best = 0;
  for (let i = 0; i < n; i++) {
    const r = pickRarity(random, pity, n === 10 && i === 9 && best < 3 ? 3 : 1), g = gain(owned, pickCard(random, r, week).id);
    pity = r === 5 ? 0 : pity + 1; best = Math.max(best, r); owned = g.owned; cards.push(g.drawn);
  }
  return { pity, owned, cards, coins: cards.reduce((s, c) => s + c.coins, 0) };
}
export const collected = (owned: Owned): number => CARDS.filter((c) => Object.hasOwn(owned, c.id)).length;

// ---- daily goals
export type GoalKind = 'duels' | 'wins' | 'goals' | 'saves' | 'signature' | 'draws';
export interface DailyGoal { kind: GoalKind; need: number; have: number }
const GOALS: readonly { kind: GoalKind; need: number }[] = [{ kind: 'duels', need: 3 }, { kind: 'wins', need: 1 }, { kind: 'goals', need: 8 }, { kind: 'saves', need: 3 }, { kind: 'signature', need: 3 }, { kind: 'draws', need: 1 }, { kind: 'duels', need: 2 }, { kind: 'goals', need: 5 }, { kind: 'saves', need: 2 }];
/** Three different goals, the same for everybody on that day. */
export function goalsOf(day: number): DailyGoal[] {
  const out: DailyGoal[] = [];
  for (let i = 0; out.length < 3; i++) { const g = GOALS[(day * 5 + i * 4) % GOALS.length]!; if (!out.some((o) => o.kind === g.kind)) out.push({ ...g, have: 0 }); }
  return out;
}
/** Adds what was done; returns the new list and the coins for goals that were reached just now. */
export function advanceGoals(goals: readonly DailyGoal[], done: Readonly<Partial<Record<GoalKind, number>>>): { goals: DailyGoal[]; coins: number } {
  let coins = 0;
  const next = goals.map((g) => { const have = Math.min(g.need, g.have + (done[g.kind] ?? 0)); if (have >= g.need && g.have < g.need) coins += REWARD.goal; return { ...g, have }; });
  return { goals: next, coins };
}
