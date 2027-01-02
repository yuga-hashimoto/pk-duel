import { solveLaunch, solveSkim, type Wobble } from './ball';
import { BALL_R, SPOT_Z } from './constants';
import { clamp, clamp01, lerp, smooth } from './mathx';
import type { Rng } from './rng';
import type { Foot, KickCommand, RunUp, Technique, Vec2, Vec3 } from './types';

export interface KickTuning { window: number; errorScale: number; accuracy: number; shotPower: number; /** side spin relative to the usual */ bend?: number }
export interface Strike extends Launch { target: Vec2; speed: number; sigma: number }
export interface Launch { vel: Vec3; spin: Vec3; wobble: Wobble | null; slippery: boolean }
export const BALL_SPOT: Vec3 = { x: 0, y: BALL_R, z: SPOT_Z };

export interface TechniqueSpec {
  /** m/s at no charge and at full charge */
  speed: readonly [number, number];
  /** pace relative to the opponent's usual pace (CPU takers) */
  pace: number;
  /** placement error factor */
  sigma: number;
  /** side spin, rad/s; positive bends towards the kicking foot's opposite side */
  bend: number;
  /** how strongly the body shows the side; the sign is always true */
  tell: number;
  /** usual run-up angle, radians */
  angle: number;
}
export const TECHNIQUES: Readonly<Record<Technique, TechniqueSpec>> = {
  inside: { speed: [15.5, 24], pace: 0.96, sigma: 0.85, bend: 10, tell: 1, angle: 0.5 },
  instep: { speed: [19, 30.5], pace: 1.12, sigma: 2.9, bend: 0, tell: 1.12, angle: 0.38 },
  curl: { speed: [15.5, 24], pace: 0.98, sigma: 1.08, bend: 52, tell: 0.9, angle: 0.72 },
  outside: { speed: [15.5, 24], pace: 0.96, sigma: 1.3, bend: -40, tell: 0.74, angle: 0.24 },
  knuckle: { speed: [19, 27.5], pace: 1.05, sigma: 2.4, bend: 0, tell: 1, angle: 0.32 },
  low: { speed: [17, 27], pace: 1.03, sigma: 1, bend: 5, tell: 1, angle: 0.45 },
  panenka: { speed: [12.5, 12.5], pace: 1, sigma: 0.9, bend: 0, tell: 1, angle: 0.46 },
};
export const TECHNIQUE_ORDER = ['inside', 'instep', 'curl', 'outside', 'knuckle', 'low', 'panenka'] as const satisfies readonly Technique[];

export interface RunUpSpec { duration: number; stutters: readonly number[]; hop: boolean; speed: number; sigma: number; /** seconds the body tell starts later than usual */ hide: number }
export const RUN_UPS: Readonly<Record<RunUp, RunUpSpec>> = {
  normal: { duration: 1.5, stutters: [], hop: false, speed: 1, sigma: 1, hide: 0 },
  stop: { duration: 2, stutters: [2], hop: false, speed: 0.94, sigma: 1.08, hide: 0 },
  hop: { duration: 1.9, stutters: [], hop: true, speed: 0.95, sigma: 1.1, hide: 0 },
  short: { duration: 1.05, stutters: [], hop: false, speed: 0.92, sigma: 0.95, hide: 0.07 },
  long: { duration: 2.2, stutters: [], hop: false, speed: 1.07, sigma: 1.12, hide: -0.04 },
};
export const RUN_UP_ORDER = ['normal', 'stop', 'hop', 'short', 'long'] as const satisfies readonly RunUp[];

/** Below this power the pace falls away from the usual range, down to a ball that is only stroked. */
export const GENTLE_POWER = 0.22;
/** m/s of the slowest lifted and the slowest rolling ball; a ball aimed higher than 1 m needs more to get there. */
const SOFT = { lifted: 12.4, perMetre: 1, rolling: 8 } as const;
const slowest = (technique: Technique, y: number): number => technique === 'low' ? SOFT.rolling : SOFT.lifted + SOFT.perMetre * Math.max(0, y - 1);
/** m/s off the foot for this power, before skill, run-up and timing. `targetY`: height aimed at in the goal, metres. */
export function paceOf(technique: Technique, power: number, targetY: number): number {
  const [from, to] = TECHNIQUES[technique].speed;
  if (technique === 'panenka') return from;
  const usual = (p: number) => lerp(from, to, clamp(p, 0, 1.1));
  return power >= GENTLE_POWER ? usual(power) : lerp(slowest(technique, targetY), usual(GENTLE_POWER), clamp01(power / GENTLE_POWER));
}

/** Lifting the ball under the bar is the hardest shot to save and the easiest to waste. */
const HIGH_RISK = 3.8;
/** One-sigma placement error in metres. Continuous and monotonic in every mistake, so it can be learned. Deciding early is no mistake here. */
export function kickSigma(c: KickCommand, k: KickTuning, runUp: RunUp = 'normal'): number {
  const mistimed = Math.max(0, c.timingError - k.window);
  const over = Math.max(0, c.power - 0.9);
  const base = lerp(0.17, 0.085, k.accuracy) * TECHNIQUES[c.technique].sigma * RUN_UPS[runUp].sigma * (1 + HIGH_RISK * smooth(0.9, 1.9, c.aim.y));
  return (base + 3 * mistimed + 0.5 * over) * k.errorScale;
}

/** Turns "this kind of kick, to there, at this pace" into a ball in the air. Shared by both sides. */
export function launch(technique: Technique, target: Vec2, speed: number, foot: Foot, power: number, flick: number, rng: Rng, bend = 1): Launch {
  const k = foot === 'right' ? 1 : -1, spec = TECHNIQUES[technique];
  const side = technique === 'panenka' || technique === 'knuckle' ? 0 : (spec.bend * k + clamp(flick, -1, 1) * 24) * bend;
  const slippery = technique === 'knuckle' || speed > 25;
  if (technique === 'low') {
    // Rolling grass holds a soft ball straight, so it is not given a bend that it would not take.
    const spin = { x: -20, y: side * smooth(SOFT.rolling, spec.speed[0], speed), z: 0 };
    return { spin, vel: solveSkim(BALL_SPOT, target.x, speed, spin), wobble: null, slippery };
  }
  const roll = technique === 'panenka' ? 18 : technique === 'knuckle' ? 0 : technique === 'instep' ? -14 : lerp(-6, 26, smooth(0.5, 1, 1 - power));
  const spin = { x: roll, y: side, z: 0 };
  const wobble = technique === 'knuckle' ? { ax: rng.range(13, 19) * (rng.chance(0.5) ? 1 : -1), ay: rng.range(5, 9), freq: rng.range(1.7, 2.3), phase: rng.range(-0.5, 0.5) } : null;
  return { spin, vel: solveLaunch(BALL_SPOT, target, speed, spin, wobble), wobble, slippery };
}

export function strike(c: KickCommand, k: KickTuning, rng: Rng, foot: Foot = 'right', runUp: RunUp = 'normal'): Strike {
  const sigma = kickSigma(c, k, runUp);
  const mistimed = Math.max(0, c.timingError - k.window);
  const over = Math.max(0, c.power - 0.95);
  const target = {
    x: c.aim.x + rng.gauss() * sigma,
    y: Math.max(BALL_R, c.aim.y + rng.gauss() * sigma * 0.75 + over * 2.6 * k.errorScale),
  };
  // A strong leg counts for less in a ball that is stroked.
  const paced = paceOf(c.technique, c.power, target.y) + (c.technique === 'panenka' ? 0 : k.shotPower * 2 * clamp01(c.power / GENTLE_POWER));
  const factor = c.technique === 'panenka' ? 1 : RUN_UPS[runUp].speed * (1 - clamp(mistimed * 2.2, 0, 0.3));
  // A slow run-up or a late foot never take a soft ball below what still gets there.
  const speed = Math.max(paced * factor, Math.min(paced, slowest(c.technique, target.y)));
  return { target, speed, sigma, ...launch(c.technique, target, speed, foot, c.power, c.curl, rng, k.bend) };
}
