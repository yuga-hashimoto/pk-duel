import { squadStrength } from '../cards';
import type { PlayerInfo } from './protocol';

export interface Candidate { me: PlayerInfo; rookie: boolean; since: number }
/** Expand within a bounded window; novice matches have a tighter power cap. */
export function distance(a: Candidate, b: Candidate, now: number): number {
  const spread = Math.min(1, Math.max(0, (now - Math.min(a.since, b.since)) / 6000));
  const rating = Math.abs(a.me.rating - b.me.rating), strength = Math.abs(squadStrength(a.me.squad, a.me.levels) - squadStrength(b.me.squad, b.me.levels));
  const r = 80 + 170 * spread, s = (a.rookie || b.rookie ? 5 : 9) + (a.rookie || b.rookie ? 7 : 13) * spread;
  return rating <= r && strength <= s ? rating / r + strength / s : Infinity;
}
export function closest<T extends Candidate>(a: Candidate, pool: readonly T[], now: number): T | undefined {
  return pool.filter(b => Number.isFinite(distance(a,b,now))).sort((x,y)=>distance(a,x,now)-distance(a,y,now) || x.since-y.since)[0];
}
