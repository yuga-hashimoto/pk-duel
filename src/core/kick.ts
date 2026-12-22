import { BALL_R, SPOT_Z } from './constants';
import { solveLaunch } from './ball';
import { clamp, lerp, smooth } from './mathx';
import type { Rng } from './rng';
import type { KickCommand, Vec2, Vec3 } from './types';

export interface KickTuning { window: number; errorScale: number; accuracy: number; shotPower: number }
export interface Strike { target: Vec2; speed: number; spin: Vec3; vel: Vec3; sigma: number }
export const BALL_SPOT: Vec3 = { x: 0, y: BALL_R, z: SPOT_Z };

/** One-sigma placement error in metres. Continuous and monotonic in every mistake, so it can be learned. */
export function kickSigma(c: KickCommand, k: KickTuning): number {
  const mistimed = Math.max(0, Math.abs(c.timingError) - k.window);
  const over = Math.max(0, c.power - 0.9);
  return (lerp(0.13, 0.06, k.accuracy) + 5.2 * mistimed + 0.045 * Math.max(0, c.aimDrift - 1.5) + 0.5 * over) * k.errorScale;
}

export function strike(c: KickCommand, k: KickTuning, rng: Rng): Strike {
  const sigma = kickSigma(c, k);
  const mistimed = Math.max(0, Math.abs(c.timingError) - k.window);
  const over = Math.max(0, c.power - 0.95);
  const panenka = c.technique === 'panenka';
  const target = {
    x: c.aim.x + rng.gauss() * sigma,
    y: Math.max(BALL_R, c.aim.y + rng.gauss() * sigma * 0.75 + over * 2.6 * k.errorScale),
  };
  const speed = panenka ? 12.5 : (lerp(15.5, 27, clamp(c.power, 0, 1.1)) + k.shotPower * 2) * (1 - clamp(mistimed * 2.2, 0, 0.3));
  const side = panenka ? 0 : clamp(c.curl, -1, 1) * 38 + (c.technique === 'inside' ? -Math.sign(c.aim.x) * 8 : 0);
  const spin = { x: panenka ? 18 : lerp(-6, 26, smooth(0.5, 1, 1 - c.power)), y: side, z: 0 };
  return { target, speed, spin, vel: solveLaunch(BALL_SPOT, target, speed, spin), sigma };
}
