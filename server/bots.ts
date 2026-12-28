import { GOALIES, MAX_LEVEL, TAKERS, strengthOf, type Card, type Owned, type Squad } from '../src/core/cards';
import type { PlayerInfo } from '../src/core/duel/protocol';
import { Rng } from '../src/core/rng';

/* Dedicated CPU opponents for when nobody is waiting. Each has a stable
   profile and team; the season ladder tracks actual ranked results separately. */

const NAMES: readonly string[] = [
  'ゆうた',
  'はると',
  'りく',
  'そうた',
  'かいと',
  'れん',
  'あおい',
  'ひなた',
  'みなと',
  'いつき',
  'たくみ',
  'だいき',
  'しょうた',
  'けんた',
  'りょう',
  'こうき',
  'はやと',
  'ゆうき',
  'たいが',
  'そら',
  'はる',
  'なぎ',
  'あさひ',
  'ひかり',
  'つばさ',
  'かずま',
  'ともや',
  'なおき',
  'まさと',
  'たかし',
  'けんじ',
  'しょう',
  'だいち',
  'ゆうと',
  'しんや',
  'こうだい',
  'さくら',
  'ゆい',
  'みお',
  'ひな',
  'あやか',
  'はるか',
  'かな',
  'まい',
  'えみ',
  'りな',
  'さき',
  'なな',
  'ゆき',
  'みさき',
  'サッカー少年',
  'ゴール前の男',
  'ぽんず',
  'ねこ先生',
  'たこ焼き',
  'キック職人',
  '雨の日キッカー',
  'PKマスター',
  '芝生の妖精',
  '背番号10',
  '週末ストライカー',
  '逆転ゴール',
  '無回転好き',
  '左足の匠',
  'ベンチ外',
  '補欠の星',
  'ロングシュート',
  'ゴール裏',
  'スタジアム民',
  'うどん県',
  'みかん',
  'らーめん',
  'おにぎり',
  'コーヒー派',
  '夜更かし',
  'Kaito',
  'Ren',
  'Sora',
  'Yuki',
  'Haru',
  'Riku',
  'Aoi',
  'Hina',
  'Yui',
  'Mio',
  'Ryo',
  'Yuta',
  'Shota',
  'Daiki',
  'Takumi',
  'Kenta',
  'Hiro',
  'Tomo',
  'Akira',
  'Mika',
  'Nana',
  'Rina',
  'Kazu',
  'Tetsu',
  'Koji',
  'Lucas',
  'Mateo',
  'Diego',
  'Liam',
  'Noah',
  'Ethan',
  'Leo',
  'Max',
  'Ben',
  'Alex',
  'Sam',
  'Ryan',
  'Jack',
  'Owen',
  'Finn',
  'Theo',
  'Hugo',
  'Louis',
  'Milan',
  'Marco',
  'Paolo',
  'Andre',
  'Rafa',
  'Bruno',
  'Rui',
  'Joao',
  'Lars',
  'Erik',
  'Nils',
  'Emil',
  'Oskar',
  'Viktor',
  'Ivan',
  'Sasha',
  'Yusuf',
  'Omar',
  'Ali',
  'Karim',
  'Tariq',
  'Kenji',
  'Minjun',
  'Jiho',
  'Wei',
  'Jun',
  'Arjun',
  'Rohan',
  'Dev',
  'Kabir',
  'Junpei',
];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const shuffle = <T>(list: readonly T[], rng: Rng): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
};
/** The level at which a card comes closest to the strength wanted. */
function levelFor(card: Card, target: number): number {
  let best = 1, gap = Infinity;
  for (let l = 1; l <= MAX_LEVEL; l++) { const d = Math.abs(strengthOf(card, l) - target); if (d < gap) { gap = d; best = l; } }
  return best;
}
const hex8 = (n: number): string => (n >>> 0).toString(16).padStart(8, '0');
/** Stable IDs generated from the catalog index; never actual player accounts. */
function botId(i: number): string {
  let a = (Math.imul(i + 1, 0x9e3779b1) ^ 0x42c0ffee) >>> 0, b = (Math.imul(i + 1, 0x85ebca6b) ^ 0x1badb002) >>> 0;
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d) >>> 0; b = Math.imul(b ^ (b >>> 16), 0x846ca68b) >>> 0;
  return hex8(a) + hex8(b);
}
function makeBot(name: string, i: number): PlayerInfo {
  const rng = new Rng((0x9e3779b1 ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0);
  const rating = 820 + Math.round((i * 1000) / (NAMES.length - 1));
  // Better rated bots tend to have stronger teams, but not all equally so: people train differently.
  const base = 61 + Math.max(0, rating - 850) * 0.031, spread = 1.8 + Math.max(0, rating - 850) * 0.011;
  const target = clamp(base + (rng.next() * 2 - 1) * spread, 56, 98);
  const low = rating < 1000 ? 1 : 2, high = rating < 1000 ? 2 : rating < 1200 ? 3 : rating < 1450 ? 4 : 5;
  const pick = (deck: readonly Card[], n: number): Card[] => {
    const pool = deck.filter((c) => c.rarity >= low && c.rarity <= high);
    return shuffle(pool.length >= n ? pool : deck, rng).slice(0, n);
  };
  const keeper = pick(GOALIES, 1)[0]!, takers = pick(TAKERS, 5);
  const squad: Squad = { keeper: keeper.id, takers: takers.map((c) => c.id) };
  const levels: Owned = Object.fromEntries([keeper, ...takers].map((c) => [c.id, levelFor(c, target)]));
  const avatar = i % 3 === 0 ? '' : `card:${squad.takers[i % squad.takers.length]!}`;
  return { id: botId(i), name, avatar, rating, squad, levels };
}

/** Every bot in the house, in a fixed order. */
export const BOTS: readonly PlayerInfo[] = NAMES.map(makeBot);
const BOT_IDS = new Set(BOTS.map((b) => b.id));
/** Whether an id belongs to a bot, so that blocking or reporting one works like it does for a person. */
export const isBot = (id: string): boolean => BOT_IDS.has(id);

const copy = (b: PlayerInfo): PlayerInfo => ({ ...b, squad: { keeper: b.squad.keeper, takers: [...b.squad.takers] }, levels: { ...b.levels } });

/** A bot near `rating` that the caller accepts; null when none is suitable. */
export function botPool(rating: number, random: () => number, accept?: (b: PlayerInfo) => boolean,pool:readonly PlayerInfo[]=BOTS): PlayerInfo | null {
  const ok = accept ? pool.filter(accept) : pool;
  if (!ok.length) return null;
  const near = [...ok].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating) || a.id.localeCompare(b.id)).slice(0, 12);
  return copy(near[Math.min(near.length - 1, Math.floor(random() * near.length))]!);
}
/** A bot near this rating, accepted or not. */
export function botTeam(rating: number, random: () => number): PlayerInfo {
  return botPool(rating, random) ?? copy(BOTS[0]!);
}

/** Ranked fallbacks always keep their actual ladder identity/rating. If no
 * suitable dedicated opponent exists, fail before booking a stake. */
export function rankedBotPool(rating:number,minimum:number,random:()=>number,pool:readonly PlayerInfo[],accept:(b:PlayerInfo)=>boolean,preferred:(b:PlayerInfo)=>boolean):PlayerInfo|null{
  const eligible=(b:PlayerInfo)=>isBot(b.id)&&b.rating>=minimum&&accept(b);
  return botPool(rating,random,b=>eligible(b)&&preferred(b),pool)??botPool(rating,random,eligible,pool);
}
