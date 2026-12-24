import type { Owned, Squad } from './cards';
import type { DailyGoal, Drawn } from './economy';
import type { Seat } from './duel/protocol';
import type { TierId } from './rating';

/** What the server tells a player about themselves. */
export interface Profile {
  id: string; name: string; coins: number; /** free draws of ten */ tickets: number; /** draws since the last five-star card */ pity: number;
  owned: Owned; squad: Squad; rating: number; peak: number; wins: number; losses: number; streak: number; seasonDuels: number;
  goals: readonly DailyGoal[]; /** matches against the CPU that still pay today */ cpuLeft: number; /** server time, ms */ now: number;
  /** shown once: coins for today's visit, and how the last season ended */
  news: { visit?: number; season?: { id: string; tier: TierId; prize: number } };
}
export interface DrawReply { cards: readonly Drawn[]; profile: Profile }
export interface RankRow { rank: number; name: string; rating: number; keeper: string; ace: string; wins: number; me: boolean }
export interface Ranking { season: string; ends: number; rows: readonly RankRow[]; /** null = has not played this season */ mine: number | null; players: number }
export type QueueMsg = { k: 'waiting'; code?: string } | { k: 'room'; id: string; ticket: string } | { k: 'fail'; why: ApiError };
export interface QueueHello { token: string; mode: 'ranked' | 'friend'; /** empty = make a new one */ code?: string; protocol: number }
export type ApiError = 'auth' | 'coins' | 'bad' | 'busy' | 'code' | 'old' | 'offline';
export interface RoomHello { ticket: string }
export type { Seat };

export const NAME_MAX = 12;
/** A name that can be shown to others, or null. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = [...v.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
  return s.length ? s : null;
}
