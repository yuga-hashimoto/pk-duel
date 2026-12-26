import type { Rarity } from './cards';

/** Everything that real money buys, and what a video pays. Gems are never staked and never become coins. */
export const PRODUCTS = [
  { id: 'pkduel.pass', yen: 800, gems: 0 },
  { id: 'pkduel.gems120', yen: 160, gems: 120 },
  { id: 'pkduel.gems650', yen: 800, gems: 650 },
  { id: 'pkduel.gems1400', yen: 1600, gems: 1400 },
  { id: 'pkduel.gems3000', yen: 3200, gems: 3000 },
] as const;
export type Product = (typeof PRODUCTS)[number];
export type ProductId = Product['id'];
export const PASS_PRODUCT: ProductId = 'pkduel.pass';
export const productOf = (id: unknown): Product | null => PRODUCTS.find((p) => p.id === id) ?? null;
/** What a purse of coins and a purse of gems pay with. */
export type Pay = 'coins' | 'gems';

/** A video is only ever shown to somebody who asks for it. */
export const AD = { coins: { value: 100, perDay: 5 }, draw: { value: 1, perDay: 3 } } as const;
export type AdKind = keyof typeof AD;
export const adKind = (v: unknown): AdKind | null => (v === 'coins' || v === 'draw' ? v : null);

/** Asked once, before the first purchase. '' = not asked yet. */
export type Age = '' | 'u16' | 'u18' | 'adult';
/** yen in one month */
const LIMIT: Readonly<Record<Age, number>> = { '': 0, u16: 5000, u18: 20000, adult: Infinity };
export const overLimit = (age: Age, spent: number, yen: number): boolean => spent + yen > LIMIT[age];

/** The pass lays a card beside every step of the season's road: at least so many stars. */
export const PASS: readonly Rarity[] = [3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 5];

/** Seasons are written '2026-12'. */
const month = (season: string, by: number): string => { const [y, m] = season.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m - 1 + by)).toISOString().slice(0, 7); };
export const nextSeason = (season: string): string => month(season, 1);
export const prevSeason = (season: string): string => month(season, -1);
