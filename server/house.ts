import { STARTERS, type Owned, type Squad } from '../src/core/cards';
import type { PlayerInfo } from '../src/core/duel/protocol';

/** Teams of the house: opponents for the first players, when there is nobody else's team to borrow yet. */
const TEAMS: readonly { name: string; rating: number; squad: Squad; level: number }[] = [
  { name: '商店街イレブン', rating: 900, squad: { keeper: 'heno', takers: ['gen', 'tome', 'sato', 'manabu', 'pochi'] }, level: 1 },
  { name: '風凪ジュニア', rating: 1000, squad: STARTERS, level: 2 },
  { name: 'どうぶつFC', rating: 1080, squad: { keeper: 'gonta', takers: ['kero', 'rabi', 'linlin', 'pochi', 'garuru'] }, level: 2 },
  { name: '荒野の5人', rating: 1160, squad: { keeper: 'pedro', takers: ['jesse', 'garo', 'elsol', 'homura', 'vega'] }, level: 1 },
  { name: '百鬼夜行', rating: 1270, squad: { keeper: 'toto', takers: ['kawa', 'bones', 'zon', 'mirabel', 'garuru'] }, level: 2 },
  { name: 'ワールドプロ', rating: 1360, squad: { keeper: 'seo', takers: ['nyberg', 'okoro', 'moreau', 'aoi', 'sorel'] }, level: 4 },
  { name: '伝説の騎士団', rating: 1480, squad: { keeper: 'gran', takers: ['leon', 'tsurugi', 'hayate', 'ragna', 'nefer'] }, level: 2 },
  { name: '神々の庭', rating: 1650, squad: { keeper: 'ashura', takers: ['suzaku', 'zero', 'astra', 'raigo', 'ryuga'] }, level: 2 },
];
const levels = (s: Squad, l: number): Owned => Object.fromEntries([s.keeper, ...s.takers].map((id) => [id, l]));
/** One of the three teams closest in rating. */
export function houseTeam(rating: number, random: () => number): PlayerInfo {
  const t = [...TEAMS].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating))[Math.floor(random() * 3)]!;
  return { id: `house:${t.rating}`, name: t.name, rating: t.rating, squad: t.squad, levels: levels(t.squad, t.level) };
}
