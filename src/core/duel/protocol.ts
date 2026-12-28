import { cardOf, goalieProfile, goalieSkill, takerProfile, takerSkill, type KeeperCard, type Owned, type Squad, type TakerCard } from '../cards';
import type { KeeperSkill, ShooterSkill } from '../cards/skills';
import type { Drawn } from '../economy';
import { TECHNIQUE_ORDER } from '../kick';
import { FORMS } from '../motion/forms';
import { clamp } from '../mathx';
import { learnt } from '../stats';
import type { Outcome, Role, RunUp } from '../types';
import type { DuelSetup, Move, Stamped } from './duelKick';

/** Messages between the two players and the server. Bump when old apps must not play with new ones. */
export const PROTOCOL = 6; // New catalog IDs are not understood by earlier clients.
export type Seat = 0 | 1;
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
export const EMOTE_PRESETS = { hello: 0, challenge: 2, rematch: 4, goodGame: 4 } as const;
export type EmotePreset = keyof typeof EMOTE_PRESETS;
export const EMOTES = ['👋', '😎', '🔥', '😱', '👏', '🤔'] as const;

export interface PlayerInfo { id: string; name: string; /** see core/social; teams of the house have none */ avatar?: string; rating: number; squad: Squad; levels: Owned }
export interface KickSpec { n: number; shooter: Seat; seed: number; pressure: number; /** server time from which the run-up may start, and when it starts by itself */ opens: number; closes: number; /** what the CPU has seen of its opponent at this table (`trait`), oldest first */ seen?: readonly number[] }
/** What a ranked match changed. `coins`: everything together, the own stake not counted as a win; negative after a defeat. */
export interface Reward { coins: number; rating: number; delta: number; /** wins in a row, this one included */ streak: number; /** part of the coins that the streak brought */ bonus: number; /** a card for the streak */ card: Drawn | null; /** in one of the first matches: coins for the goals, part of `coins`, and how many such matches are left */ rookie: { coins: number; left: number } | null; /** matches in the piggy bank now */ piggy: number }
/** `absent`: the other one never came, so there was no match and the stakes go back */
export type EndReason = 'score' | 'left' | 'absent';

export type ServerMsg =
  | { k: 'match'; seat: Seat; players: readonly [PlayerInfo, PlayerInfo]; /** the seat that the CPU plays */ cpu: Seat | null; friendly: boolean; /** coins each of them has put in */ stake: number; now: number }
  | { k: 'state'; scored: readonly { seat: Seat; goal: boolean }[]; spec: KickSpec | null; go: { at: number; runUp: RunUp } | null; moves: readonly Stamped[] }
  | { k: 'kick'; spec: KickSpec }
  | { k: 'go'; n: number; at: number; runUp: RunUp }
  | { k: 'move'; n: number; m: Stamped }
  | { k: 'verdict'; n: number; outcome: Outcome; moves: readonly Stamped[]; /** x, y, z in centimetres, 30 per second from the strike */ track: readonly number[]; scored: readonly { seat: Seat; goal: boolean }[] }
  | { k: 'emote'; seat: Seat; i: number; preset?: EmotePreset }
  | { k: 'away'; seat: Seat; until: number | null }
  | { k: 'end'; winner: Seat; reason: EndReason; reward: Reward | null; weeklyScore?: number }
  /** after the end: who wants another match; `open` false = there will be none */
  | { k: 'again'; wants: readonly [boolean, boolean]; open: boolean; why?: 'left' | 'coins' }
  | { k: 'pong'; c: number; s: number };
export const EMOTE_GAP = 1200;
export function validEmote(i: unknown, preset: unknown): boolean { return typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < EMOTES.length && (preset === undefined || (typeof preset === 'string' && Object.prototype.hasOwnProperty.call(EMOTE_PRESETS, preset) && EMOTE_PRESETS[preset as EmotePreset] === i)); }
export type ClientMsg = { k: 'start'; n: number } | { k: 'move'; n: number; m: Stamped } | { k: 'emote'; i: number; preset?: EmotePreset } | { k: 'ping'; c: number } | { k: 'leave' } | { k: 'again'; maxStake?: number };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function cleanMove(v: unknown): Move | null {
  if (!obj(v)) return null;
  if (v.k === 'dive') return num(v.x) && num(v.y) ? { k: 'dive', x: clamp(v.x, -3.6, 3.6), y: clamp(v.y, 0.16, 2.4) } : null;
  if (v.k === 'feint' || v.k === 'look') return v.dir === 1 || v.dir === -1 ? { k: v.k, dir: v.dir } : null;
  if (v.k !== 'shot' || !obj(v.shot) || !obj(v.shot.aim)) return null;
  const { technique, aim, power, curl } = v.shot as { technique: unknown; aim: Record<string, unknown>; power: unknown; curl: unknown }, t = TECHNIQUE_ORDER.find((x) => x === technique);
  return t && num(aim.x) && num(aim.y) && num(power) && num(curl) ? { k: 'shot', shot: { technique: t, aim: { x: clamp(aim.x, -4.1, 4.1), y: clamp(aim.y, 0.1, 2.95) }, power: clamp(power, 0, 1.1), curl: clamp(curl, -1, 1) } } : null;
}
/** Whatever arrives from a client becomes a valid message or nothing. */
export function parseClient(text: unknown): ClientMsg | null {
  if (typeof text !== 'string' || text.length > 600) return null;
  let v: unknown; try { v = JSON.parse(text); } catch { return null; }
  if (!obj(v)) return null;
  const n = v.n, whole = Number.isInteger(n) && (n as number) >= 0;
  if (v.k === 'ping') return num(v.c) ? { k: 'ping', c: v.c } : null;
  if (v.k === 'leave') return { k: v.k };
  if (v.k === 'again') return { k: v.k, ...(num(v.maxStake) && Number.isInteger(v.maxStake) && v.maxStake >= 0 ? { maxStake: v.maxStake } : {}) };
  if (v.k === 'emote') return validEmote(v.i, v.preset) ? { k: 'emote', i: v.i as number, ...(v.preset === undefined ? {} : {preset: v.preset as EmotePreset}) } : null;
  if (v.k === 'start') return whole ? { k: 'start', n: n as number } : null; // the card decides the run-up, whatever else is sent
  if (v.k !== 'move' || !whole || !obj(v.m) || !Number.isInteger(v.m.step)) return null;
  const move = cleanMove(v.m.move); return move ? { k: 'move', n: n as number, m: { step: v.m.step as number, move } } : null;
}

/** The team member whose turn it is: the n-th kick of a player is taken by the n-th taker. */
export const takerAt = (p: Pick<PlayerInfo, 'squad'>, turn: number): string => p.squad.takers[turn % p.squad.takers.length]!;
const skillOf = (p: PlayerInfo, id: string): ShooterSkill => takerSkill(cardOf(id) as TakerCard, p.levels[id] ?? 1);
const gloves = (p: PlayerInfo): KeeperSkill => goalieSkill(cardOf(p.squad.keeper) as KeeperCard, p.levels[p.squad.keeper] ?? 1);

/** Everything both sides need to simulate the same kick. */
export function setupOf(players: readonly [PlayerInfo, PlayerInfo], spec: KickSpec, turn: number, cpu: Seat | null): DuelSetup {
  const s = players[spec.shooter], k = players[other(spec.shooter)], id = takerAt(s, turn), role: Role | null = cpu === null ? null : cpu === spec.shooter ? 'shooter' : 'keeper', shooter = takerProfile(id);
  return { seed: spec.seed, pressure: spec.pressure, foot: shooter.foot, runUp: FORMS[shooter.form].runUp, skill: { shooter: skillOf(s, id), keeper: gloves(k) }, habits: learnt(spec.seen ?? []), cpu: role, level: cpu === null ? 0 : cpuLevel(players[cpu].rating), shooter, keeper: goalieProfile(k.squad.keeper) };
}
/** 0..1: how well the CPU plays for somebody with this rating. */
export const cpuLevel = (rating: number): number => clamp((rating - 850) / 850, 0, 1);

