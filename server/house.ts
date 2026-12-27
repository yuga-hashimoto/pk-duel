import { botTeam } from './bots';
import type { PlayerInfo } from '../src/core/duel/protocol';

/** Ratings of the old house teams, whose names live in the translation table. Kept for the weekly challenge and older tests. */
const HOUSE = [900, 1000, 1080, 1160, 1270, 1360, 1480, 1650] as const;

/** One of the many bots near this rating, under a house id that has a name in every language. */
export function houseTeam(rating: number, random: () => number): PlayerInfo {
  const bot = botTeam(rating, random), id = HOUSE.reduce((a, b) => (Math.abs(a - rating) <= Math.abs(b - rating) ? a : b));
  return { ...bot, id: `house:${id}` };
}
