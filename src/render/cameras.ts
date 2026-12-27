import { GOAL_H, GOAL_HALF_W, KEEPER_Z, SPOT_Z } from '../core/constants';
import { clamp, lerp, smooth } from '../core/mathx';
import type { Foot, KeeperCues, Vec3 } from '../core/types';

export interface Shot { pos: Vec3; look: Vec3; /** vertical degrees */ fov: number; /** radians the head is tilted, positive to the left */ roll?: number }
const RAD = Math.PI / 180;
/** Vertical field of view that shows at least `v` degrees vertically and `h` degrees horizontally. */
export const fit = (v: number, h: number, aspect: number) => Math.max(v, (2 * Math.atan(Math.tan((h * RAD) / 2) / aspect)) / RAD);
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
export const mixShot = (a: Shot, b: Shot, t: number): Shot => ({ pos: mix(a.pos, b.pos, t), look: mix(a.look, b.look, t), fov: lerp(a.fov, b.fov, t), roll: lerp(a.roll ?? 0, b.roll ?? 0, t) });

/** 0 = wide screen, 1 = phone held upright. */
const tallness = (aspect: number) => clamp((1.3 - aspect) / 0.7, 0, 1);

/** Behind the taker, who stands ready beside the ball. From high enough that the goal, the ball and the taker lie above each other and hide nothing. */
function readyShot(taker: Vec3, aspect: number): Shot {
  const tall = tallness(aspect), away = lerp(5.6, 6.4, tall), z = taker.z + away, y = lerp(2.35, 3.9, tall), x = taker.x * lerp(0.45, 0.82, tall);
  // The goal in the middle, and as wide as it takes to have the taker at the side.
  const goal = Math.atan((GOAL_HALF_W + 0.35) / z), man = Math.abs(Math.atan2(taker.x - x, away) - Math.atan2(-x, z)) + Math.atan(0.42 / away);
  return { pos: { x, y, z }, look: { x: 0, y: y - Math.tan(lerp(9.5, 13, tall) * RAD) * z, z: 0 }, fov: fit(27, (2 * Math.max(goal, man)) / RAD, aspect) };
}

/** Behind the shooter, on the side opposite to the run-up, so the keeper is never hidden by the shooter. The whole goal and the ball stay in the picture until the kick is over. `wait`: 1 before the first step. */
export function shooterShot(foot: Foot, t: number, ball: Vec3, aspect: number, wait = 0, taker: Vec3 | null = null): Shot {
  const run = runShot(foot, t, ball, aspect, taker);
  return wait > 0 && taker ? mixShot(run, readyShot(taker, aspect), wait) : run;
}
function runShot(foot: Foot, t: number, ball: Vec3, aspect: number, taker: Vec3 | null): Shot {
  const k = foot === 'right' ? 1 : -1, after = smooth(0.05, 0.55, t), tall = tallness(aspect);
  // A tall screen has room above and below: from higher up, goal and ball lie apart and a finger can draw from one to the other.
  const y = lerp(2.15, 3.9, tall), z = lerp(22, 20.6, tall) - after * lerp(3.2, 2.2, tall), down = lerp(3.7, 13, tall) - after * lerp(-0.3, 5, tall);
  return {
    // Nobody hides anything from up there, so it may go along with the taker, who would run out of a narrow picture.
    pos: { x: lerp(1.25 * k, (taker?.x ?? 0) * 0.72, tall) * (1 - after * 0.4), y: y - after * 0.9 * tall, z },
    look: { x: ball.x * 0.14 * after, y: y - after * 0.9 * tall - Math.tan(down * RAD) * z, z: 0 },
    // The goal seen from the side of the camera, and a little grass beside the posts.
    fov: fit(15.2, lerp(21.5, 22.6, tall) + after * lerp(3.8, 3.4, tall), aspect),
  };
}

type Lean = Pick<KeeperCues, 'shoulderLean' | 'hipDrop'>;
const STILL: Lean = { shoulderLean: 0, hipDrop: 0 };
/** First person while reading; pulls back behind the goal as soon as the keeper leaves the ground. */
export function keeperShot(t: number, launch: number | null, shooter: Vec3, keeper: Vec3, ball: Vec3, aspect: number, body: Lean = STILL): Shot & { body: number } {
  const near = smooth(-1.6, -0.3, t);
  const read: Shot = {
    // The eyes move with the body, so every fake step and the start of every dive is felt at once.
    pos: { x: keeper.x * 0.5 + body.shoulderLean * 0.9, y: 1.66 - body.hipDrop * 0.16, z: KEEPER_Z + 0.5 },
    look: { x: lerp(shooter.x * 0.6, 0, near * 0.6) + body.shoulderLean * 0.5, y: lerp(1.02, 0.92, near), z: lerp(shooter.z, SPOT_Z, near) },
    fov: fit(lerp(17, 15.5, near), lerp(20, 14.5, near), aspect),
    roll: body.shoulderLean * -0.42,
  };
  const go = Math.min(launch ?? 9, 0.12), w = smooth(go - 0.02, go + 0.26, t);
  if (w <= 0) return { ...read, body: 0 };
  const follow = aspect < 1 ? 0.75 : 0.3, x = keeper.x * follow;
  const wide: Shot = { pos: { x: x * 0.7, y: 1.95, z: -5.2 }, look: { x, y: 1.05, z: Math.min(2, Math.max(-1, ball.z)) }, fov: Math.min(68, fit(40, 74, aspect)) };
  return { ...mixShot(read, wide, w), body: smooth(0.35, 0.8, w) };
}

/** Widest the camera opens to keep a rebound in the picture, vertical degrees. */
const WIDEST = 58;
/**
 * The ball has come off the keeper or the frame: rise, step back and turn until both the ball and the goal it came from are in the picture.
 * `behind`: watched from behind the goal. When the two no longer fit together, the ball wins. `w`: 0..1 of the way from `base`.
 */
export function followShot(base: Shot, ball: Vec3, aspect: number, behind: boolean, w: number): Shot {
  if (w <= 0) return base;
  const pos = behind
    ? { x: base.pos.x * 0.5, y: Math.max(base.pos.y, 3), z: clamp(ball.z - 7, -8.8, -6.2) }
    : { x: base.pos.x, y: Math.max(base.pos.y, 4.4), z: clamp(ball.z + 9, Math.max(base.pos.z, 17), 34) };
  const ahead = behind ? 1 : -1;
  const angles = (p: Vec3) => { const x = p.x - pos.x, z = (p.z - pos.z) * ahead; return { yaw: Math.atan2(x, z), pitch: Math.atan2(p.y - pos.y, Math.hypot(x, z)) }; };
  const b = angles(ball), points = [b, ...[-1, 1].flatMap((s) => [angles({ x: s * (behind ? 1.2 : GOAL_HALF_W), y: 0, z: 0 }), angles({ x: s * (behind ? 1.2 : GOAL_HALF_W), y: GOAL_H, z: 0 })])];
  const widest = (WIDEST * RAD) / 2, across = Math.atan(Math.tan(widest) * aspect), margin = 3 * RAD;
  const centre = (key: 'yaw' | 'pitch', half: number) => {
    const all = points.map((p) => p[key]), lo = Math.min(...all), hi = Math.max(...all);
    return { at: clamp((lo + hi) / 2, b[key] - (half - margin), b[key] + (half - margin)), half: Math.min(half, (hi - lo) / 2 + margin) };
  };
  const yaw = centre('yaw', across), pitch = centre('pitch', widest);
  const far = 10, look = { x: pos.x + Math.sin(yaw.at) * Math.cos(pitch.at) * far, y: pos.y + Math.sin(pitch.at) * far, z: pos.z + ahead * Math.cos(yaw.at) * Math.cos(pitch.at) * far };
  const fov = Math.min(WIDEST, fit((2 * pitch.half) / RAD, (2 * yaw.half) / RAD, aspect));
  return mixShot(base, { pos, look, fov }, w);
}

export type ReplayAngle = 'strike' | 'net' | 'front' | 'wide';
const REPLAY_ANGLES=['strike','front','net','wide'] as const;
export const nextReplayAngle=(angle:ReplayAngle):ReplayAngle=>REPLAY_ANGLES[(REPLAY_ANGLES.indexOf(angle)+1)%REPLAY_ANGLES.length]!;
export function replayShot(angle: ReplayAngle, ball: Vec3, keeper: Vec3, foot: Foot, aspect: number): Shot {
  const k = foot === 'right' ? 1 : -1;
  if (angle === 'wide') return {pos:{x:18*k,y:10,z:8},look:{x:0,y:1.1,z:8},fov:fit(35,62,aspect)};
  if (angle === 'strike') return { pos: { x: 3.4 * k, y: 1.05, z: 8.4 }, look: { x: 0, y: 0.85, z: 11.5 }, fov: fit(30, 27, aspect) };
  if (angle === 'net') return { pos: { x: -Math.sign(keeper.x || 1) * 1.9, y: 0.75, z: -3.4 }, look: { x: ball.x * 0.7, y: Math.max(0.6, ball.y * 0.7), z: Math.max(0, ball.z * 0.35) }, fov: fit(46, 48, aspect) };
  return { pos: { x: keeper.x * 0.35, y: 1.25, z: 7.6 }, look: { x: keeper.x * 0.8 + ball.x * 0.1, y: Math.max(0.7, keeper.y), z: 0 }, fov: fit(27, 30, aspect) };
}

/** Close-up of whoever won the kick. */
export function heroShot(goal: boolean, shooter: Vec3, keeper: Vec3, age: number, aspect: number): Shot {
  const drift = age * 0.12, at = goal ? shooter : keeper;
  return { pos: { x: at.x + 1.35 - drift, y: goal ? 1.35 : 1.15, z: at.z + (goal ? -4.1 : 4.4) }, look: { x: at.x, y: clamp(at.y + (goal ? 0.3 : 0.2), 0.55, 1.5), z: at.z }, fov: fit(30, 24, aspect) };
}

/** Slow half circle around somebody who presents themselves. On a tall screen the card covers the lower half. */
export function showShot(at: Vec3, keeper: boolean, time: number, aspect: number): Shot {
  const a = Math.sin(time * 0.35) * 0.5, d = 4.6, k = keeper ? 1 : -1, tall = aspect < 1;
  return { pos: { x: at.x + Math.sin(a) * d, y: 1.25, z: at.z + k * Math.cos(a) * d }, look: { x: at.x + (tall ? 0 : k * 0.75), y: tall ? 0.35 : 1.0, z: at.z }, fov: fit(tall ? 46 : 32, 26, aspect) };
}

export function menuShot(time: number, aspect: number): Shot {
  // Beside the menu on the left: the less room it leaves, the further the goal moves to the right. Phones held sideways leave the least.
  const a = Math.sin(time * 0.045) * 0.5, x = aspect > 1.95 ? -4.6 : aspect > 1 ? (aspect - 2.05) * 3.2 : 0;
  return { pos: { x: 7.6 * Math.sin(a) + 2.6, y: 1.5 + 0.25 * Math.sin(time * 0.1), z: 16.6 }, look: { x, y: aspect > 1 ? 1.75 : 2.6, z: 0 }, fov: fit(29, 26, aspect) };
}
