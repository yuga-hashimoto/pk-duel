import { BALL_M, BALL_R, DT, GRAVITY } from './constants';
import type { Vec2, Vec3 } from './types';

const AREA = Math.PI * BALL_R * BALL_R;
const DRAG = (0.5 * 1.2 * AREA * 0.24) / BALL_M;
/** Lift coefficient grows with spin ratio; this constant gives ~0.7 m of bend at 25 m/s and 25 rad/s. */
const MAGNUS = (0.5 * 1.2 * AREA * BALL_R * 1.15) / BALL_M;

/** One semi-implicit Euler velocity update of free flight. Mutates vel. The single flight model of the game. */
export function flightVelocity(vel: Vec3, spin: Vec3, dt: number): void {
  const v = Math.hypot(vel.x, vel.y, vel.z);
  const k = DRAG * v;
  const mx = spin.y * vel.z - spin.z * vel.y;
  const my = spin.z * vel.x - spin.x * vel.z;
  const mz = spin.x * vel.y - spin.y * vel.x;
  vel.x += (-k * vel.x + MAGNUS * mx) * dt;
  vel.y += (-GRAVITY - k * vel.y + MAGNUS * my) * dt;
  vel.z += (-k * vel.z + MAGNUS * mz) * dt;
}

export interface Crossing extends Vec2 { t: number }

/** Where free flight (no bounce unless `ground`) reaches plane z. Null when it never does within 3 s. */
export function predictCrossing(pos: Vec3, vel: Vec3, spin: Vec3, z: number, ground = true): Crossing | null {
  const p = { ...pos }, v = { ...vel };
  if (v.z >= 0) return null;
  for (let i = 0; i < 360; i++) {
    const pz = p.z, px = p.x, py = p.y;
    flightVelocity(v, spin, DT);
    p.x += v.x * DT; p.y += v.y * DT; p.z += v.z * DT;
    if (ground && p.y < BALL_R && v.y < 0) { p.y = BALL_R; v.y *= -0.55; }
    if (p.z <= z) {
      const f = (pz - z) / (pz - p.z);
      return { x: px + (p.x - px) * f, y: py + (p.y - py) * f, t: (i + f) * DT };
    }
  }
  return null;
}

/** Initial velocity of the given speed whose simulated flight crosses z=0 at target. */
export function solveLaunch(from: Vec3, target: Vec2, speed: number, spin: Vec3): Vec3 {
  let ax = target.x, ay = target.y;
  const vel = { x: 0, y: 0, z: -speed };
  for (let i = 0; i < 24; i++) {
    const dx = ax - from.x, dy = ay - from.y, dz = -from.z;
    const k = speed / Math.hypot(dx, dy, dz);
    vel.x = dx * k; vel.y = dy * k; vel.z = dz * k;
    const c = predictCrossing(from, vel, spin, 0, false);
    if (!c) break;
    const ex = target.x - c.x, ey = target.y - c.y;
    if (Math.hypot(ex, ey) < 0.002) break;
    ax += ex; ay += ey;
  }
  return vel;
}
