import type { Owned, Squad } from './cards';
import type { DailyGoal, Drawn, VenueId } from './economy';
import type { AdKind, Age } from './shop';
import type { Seat } from './duel/protocol';
import type { TierId } from './rating';
import type { Provider } from './social';

/** What the server tells a player about themselves. */
export interface Profile {
  id: string; name: string; coins: number; /** free draws of ten */ tickets: number; /** draws since the last five-star card */ pity: number;
  owned: Owned; squad: Squad; rating: number; peak: number; wins: number; losses: number; streak: number; seasonDuels: number;
  /** ranked matches left in which nothing can be lost */ rookie: number;
  /** matches in the piggy bank */ piggy: number; /** cards of today's shelf that were bought */ bought: readonly string[];
  goals: readonly DailyGoal[]; /** '', 'card:<id>' or 'photo:<version>' */ avatar: string; /** sign-ins tied to this account */ linked: readonly Provider[]; /** matches against the CPU that still pay today */ cpuLeft: number; /** server time, ms */ now: number; /** when the next free coins are there; the past = now */ refillAt: number;
  /** points on this season's road, and how many of its gifts were taken */ road: { points: number; taken: number };
  /** bought currency: draws, training and today's cards, never a stake */ gems: number;
  /** this month's pass is held, and how many of its gifts were taken */ pass: boolean; passTaken: number;
  /** free single draws won by watching */ singles: number; /** videos that still pay today */ adsLeft: Record<AdKind, number>;
  age: Age; /** yen spent this month */ spent: number;
  /** shown once: coins for today's visit, and how the last season ended */
  news: { visit?: number; season?: { id: string; tier: TierId; prize: number; /** gifts of the old road that nobody had picked up */ left: { coins: number; cards: number } } };
}
export interface RoadReply { coins: number; tickets: number; gems: number; cards: readonly Drawn[]; profile: Profile }
export interface CardReply { card: Drawn; coins: number; profile: Profile }
export interface DrawReply { cards: readonly Drawn[]; profile: Profile }
export interface RankRow { rank: number; id: string; name: string; avatar: string; rating: number; keeper: string; ace: string; wins: number; /** actual settled losses for dedicated AI teams */ losses?: number; me: boolean; /** dedicated CPU entry; never a user account */ cpu?: boolean }
/** An opponent with a configured starting rating but no settled ranked game. Not a leaderboard row. */
export type AiCandidate = Pick<RankRow,'id'|'name'|'avatar'|'rating'|'keeper'|'ace'>;
export interface Ranking { season: string; ends: number; rows: readonly RankRow[]; /** null = has not played this season */ mine: number | null; /** ranked entries with actual settled games */ players: number; cpuTeams?: number; unrankedAi?: readonly AiCandidate[] }
export type QueueMsg = { k: 'waiting'; code?: string } | { k: 'room'; id: string; ticket: string } | { k: 'fail'; why: ApiError };
export interface QueueHello { token: string; mode: 'ranked' | 'friend' | 'weekly'; /** empty = make a new one */ code?: string; /** ranked: where, and so for how much */ venue?: VenueId; protocol: number; maxStake?: number; target?: string }
export type ApiError = 'gone' | 'linked' | 'switch' | 'photo' | 'limit' | 'auth' | 'coins' | 'bad' | 'busy' | 'code' | 'old' | 'offline' | 'lost';
export interface RoomHello { ticket: string; protocol: number }
export type { Seat };

export const NAME_MAX = 12;
/** A name that can be shown to others, or null. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = [...v.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
  return s.length ? s : null;
}


export interface Receipt {
  game: string; at: number; venue: number; cpu: boolean; held: number;
  state: 'pending' | 'returned' | 'settled'; reason: string; net: number;
  base: number; bonus: number; rookie: number; goals: number; other: number;
}
export interface FriendRow { id:string; name:string; state:'incoming'|'outgoing'|'friend'|'blocked'; available:boolean; invite?:string }
export interface FriendList { rows: FriendRow[]; visible:boolean }
