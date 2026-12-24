export const START_RATING = 1000, FLOOR = 100;
export const TIERS = [
  { id: 'bronze', from: 0, prize: 300 }, { id: 'silver', from: 1100, prize: 500 }, { id: 'gold', from: 1250, prize: 800 },
  { id: 'platinum', from: 1400, prize: 1200 }, { id: 'diamond', from: 1550, prize: 1800 }, { id: 'legend', from: 1700, prize: 3000 },
] as const;
export type TierId = (typeof TIERS)[number]['id'];
export const tierOf = (rating: number) => [...TIERS].reverse().find((t) => rating >= t.from) ?? TIERS[0];
/** 0..1 of the way to the next tier; 1 at the top. The lowest tier has no real bottom, so its bar starts a little below the start rating. */
export function progress(rating: number): number { const i = TIERS.indexOf(tierOf(rating)), next = TIERS[i + 1], from = Math.max(TIERS[i]!.from, START_RATING - 100); return next ? Math.max(0, (rating - from) / (next.from - from)) : 1; }

/** Elo. A win against a team driven by the CPU counts little, so the table is about people. */
export function change(me: number, rival: number, won: boolean, played: number, cpu: boolean): number {
  const k = cpu ? 10 : played < 10 ? 48 : 32, expected = 1 / (1 + 10 ** ((rival - me) / 400)), d = Math.round(k * ((won ? 1 : 0) - expected));
  return Math.max(FLOOR - me, won ? Math.max(1, d) : Math.min(-1, d));
}
/** A new month brings everybody halfway back to the start. */
export const newSeason = (rating: number): number => Math.round(START_RATING + (rating - START_RATING) / 2);
