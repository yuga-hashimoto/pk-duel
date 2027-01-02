import { cardOf, CARDS, MAX_LEVEL, ofRarity, type Card, type Owned, type Rarity } from './cards';

/** Everything about earning and spending. Coins are earned by playing (or watching a video); they cannot be bought or turned into anything outside the game. What money buys is in shop.ts. */
export const PRICE = { one: 100, ten: 1000 } as const;
/** chance of each rarity, percent, one to five stars */
export const ODDS: Readonly<Record<Rarity, number>> = { 1: 42.5, 2: 34.5, 3: 19, 4: 3, 5: 1 };
/** Goes along with every wish for a card: whoever was shown other odds, or knows other players, has to update first. */
export const ODDS_SHOWN = [...Object.values(ODDS), CARDS.length].join(' ');
/** The five-star card comes with this draw at the latest. */
export const PITY = 80;
/** The featured card's share of the five-star odds. */
export const FEATURED_SHARE = 0.5;
export const START = { coins: 500, tickets: 1 } as const;
export const REWARD = { cpuMatch: 20, cpuMatches: 5, visit: 100, goal: 100 } as const;

/** Where to play: both put the stake in, the winner takes both. `level`: the CPU is at least this good there. */
export const VENUES = [{ id: 'street', stake: 50, level: 0 }, { id: 'arena', stake: 200, level: 1150 }, { id: 'final', stake: 1000, level: 1400 }, { id: 'grand', stake: 5000, level: 1600 }] as const;
export type Venue = (typeof VENUES)[number];
export type VenueId = Venue['id'];
export const venueOf = (id: unknown): Venue | null => VENUES.find((v) => v.id === id) ?? null;
/** The first ranked matches: only in the street, a defeat costs nothing, and every goal pays (one at least), so that whoever plays has more afterwards. */
export const ROOKIE = { matches: 10, goal: 10 } as const;
export const rookieLeft = (duels: number): number => Math.max(0, ROOKIE.matches - duels);
export const entryCost = (stake: number, rookie: number): number => rookie > 0 ? 0 : stake;
export const rookieCoins = (goals: number): number => ROOKIE.goal * Math.max(1, goals);
/** The dearest place up to the wished one that the purse allows; null = not even the cheapest. `rookie`: matches left in which nothing has to be put in. */
export const affordable = (coins: number, wish: VenueId, rookie = 0): Venue | null => rookie > 0 ? VENUES[0] : VENUES.slice(0, VENUES.findIndex((v) => v.id === wish) + 1).filter((v) => v.stake <= coins).pop() ?? null;

/** Every win in a row adds this share of the stake, up to five times. `card`: every so many wins there is a card with at least `stars`. */
export const STREAK = { share: 0.2, most: 5, card: 3, stars: 3 } as const;
/** Extra coins for a win that is the n-th in a row. */
export const streakBonus = (stake: number, n: number): number => Math.round(stake * STREAK.share * Math.max(0, Math.min(STREAK.most, n - 1)));
export const cardDue = (n: number): boolean => n > 0 && n % STREAK.card === 0;

/** Free coins for a purse that ran dry, or for whoever drops by: not saved up while nobody is looking. */
export const REFILL = { coins: 100, every: 3 * 3_600_000 } as const;
/** Training: a sure level for coins, for whichever card one likes. This, times the level the card has. */
export const TRAIN: Readonly<Record<Rarity, number>> = { 1: 50, 2: 60, 3: 80, 4: 120, 5: 200 };
/** Coins for the next level; null = there is none. */
export const trainPrice = (c: Card, level: number): number | null => (level >= MAX_LEVEL ? null : TRAIN[c.rarity] * level);
/** Coins for all remaining individual training steps, assuming no duplicate cards. */
export function trainPriceToMax(c:Card, level:number):number {
  let total=0;
  for(let n=level;n<MAX_LEVEL;n++)total+=trainPrice(c,n)!;
  return total;
}

/** Every ranked match that is played to the end puts coins into the piggy bank, won or lost; a full one is opened for all of them and a card. */
export const PIGGY = { coins: 20, matches: 15, stars: 3 } as const;
/** Three cards a day that can be bought without luck, one copy each. */
export const SHELF: readonly { stars: Rarity; price: number }[] = [{ stars: 3, price: 500 }, { stars: 4, price: 5000 }, { stars: 5, price: 15000 }];
/** Coins for a copy of a card that is already at the highest level. */
export const REFUND: Readonly<Record<Rarity, number>> = { 1: 10, 2: 20, 3: 60, 4: 250, 5: 1000 };

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Days, weeks and seasons change at midnight in Japan. */
const japan = (now: number) => now + 9 * HOUR;
export const dayOf = (now: number): number => Math.floor(japan(now) / DAY);
/** Weeks start on Monday. */
export const weekOf = (now: number): number => Math.floor((dayOf(now) + 3) / 7);
/** When the next day starts. */
export const dayEnd = (now: number): number => (dayOf(now) + 1) * DAY - 9 * HOUR;
export const seasonOf = (now: number): string => new Date(japan(now)).toISOString().slice(0, 7);
export const seasonEnd = (now: number): number => { const d = new Date(japan(now)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - 9 * HOUR; };
export const featuredOf = (week: number): Card => { const five = ofRarity(5); return five[((week % five.length) + five.length) % five.length]!; };

/** Today's cards, the same for everybody. Everybody of a rarity has their turn before one comes back. */
export const shelfOf = (day: number): { card: Card; price: number }[] => SHELF.map(({ stars, price }) => { const all = ofRarity(stars), step = all.length % 7 ? 7 : 1; return { card: all[(((day * step) % all.length) + all.length) % all.length]!, price }; });

export interface Drawn { id: string; isNew: boolean; level: number; /** coins back because the level is full */ coins: number; /** what came back are gems, because gems or money paid */ inGems?: boolean }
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
/** Draws one or ten cards. Ten always hold a three-star card or better; `atLeast` holds for every card. */
export function draw(state: DrawState, n: 1 | 10, week: number, random: () => number, atLeast: Rarity = 1): DrawResult {
  let { pity, owned } = state; const cards: Drawn[] = []; let best = 0;
  for (let i = 0; i < n; i++) {
    const r = pickRarity(random, pity, n === 10 && i === 9 && best < 3 ? 3 : atLeast), g = gain(owned, pickCard(random, r, week).id);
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

// ---- the road of a season
export interface RoadStep { /** points it takes to get here */ at: number; coins?: number; /** a card with at least so many stars */ card?: Rarity; /** free draws of ten */ tickets?: number }
/** Points for playing, winning and daily goals; the road starts again every month. */
export const POINTS = { match: 10, win: 10, goal: 20 } as const;
const GIFTS: readonly Omit<RoadStep, 'at'>[] = [{ coins: 100 }, { card: 3 }, { coins: 200 }, { coins: 200 }, { tickets: 1 }, { coins: 300 }, { card: 3 }, { coins: 300 }, { coins: 400 }, { card: 4 }, { coins: 400 }, { card: 3 }, { coins: 500 }, { coins: 500 }, { tickets: 1 }, { coins: 600 }, { card: 4 }, { coins: 800 }, { coins: 1000 }, { card: 5 }];
export const ROAD: readonly RoadStep[] = GIFTS.map((g, i) => ({ ...g, at: (i + 1) * 60 }));
/** How many steps are behind somebody with so many points. */
export const stepsAt = (points: number): number => ROAD.filter((r) => r.at <= points).length;

