import { clamp } from '../core/mathx';
import type { Vec2 } from '../core/types';

/** Pure input maths. World x is the shooter's right; the keeper camera is mirrored, so keeper maps negate x. */
export const AIM_LIMIT = { x: 4.1, top: 2.95, bottom: 0.12 };
export const START_AIM: Vec2 = { x: 0, y: 0.95 };
export const clampAim = (a: Vec2): Vec2 => ({ x: clamp(a.x, -AIM_LIMIT.x, AIM_LIMIT.x), y: clamp(a.y, AIM_LIMIT.bottom, AIM_LIMIT.top) });

/** Thumb drag in pixels → aim change in metres. 42 % of the short screen side crosses the whole goal. */
export function dragAim(from: Vec2, dx: number, dy: number, shortSide: number, sensitivity: number): Vec2 {
  const gain = (7.32 / (shortSide * 0.42)) * sensitivity;
  return clampAim({ x: from.x + dx * gain, y: from.y - dy * gain * 0.72 });
}

export const SWIPE_START = 0.055;
/** Swipe (pixels, plus its speed in px/ms) → dive target. Fast short flicks reach as far as long swipes. */
export function swipeDive(dx: number, dy: number, speed: number, shortSide: number, sensitivity: number): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len < 1) return { x: 0, y: 1 };
  const force = clamp(((len + speed * 110) / (shortSide * 0.34)) * sensitivity, 0.45, 1), ux = dx / len, uy = -dy / len;
  // Mostly vertical swipes stay central: up = jump, down = low block.
  const x = Math.abs(ux) < 0.34 ? 0 : -ux * 3.35 * force * (1 + 0.12 * Math.abs(uy));
  return { x: clamp(x, -3.4, 3.4), y: clamp(x === 0 ? (uy > 0 ? 2.25 : 0.35) : 0.8 + uy * 1.95 * Math.max(0.75, force), 0.22, 2.2) };
}

/** Cursor position (0..1 of the screen) → dive target; the screen stands for the goal seen from inside. */
export const cursorDive = (nx: number, ny: number): Vec2 => ({ x: clamp(-(nx - 0.5) * 2 * 3.75, -3.4, 3.4), y: clamp(2.45 - ny * 2.5, 0.22, 2.3) });

/** Direction keys or stick (x right, y up on screen, -1..1) → dive target. */
export function directionDive(x: number, y: number): Vec2 {
  if (Math.abs(x) < 0.3) return { x: 0, y: y > 0.3 ? 2.25 : y < -0.3 ? 0.35 : 1 };
  return { x: -Math.sign(x) * (2.35 + 0.65 * Math.min(1, Math.abs(x))), y: y > 0.3 ? 1.85 : y < -0.3 ? 0.35 : 0.85 };
}

export const KEY_DIVES: Readonly<Record<string, readonly [number, number]>> = { KeyQ: [-1, 1], KeyE: [1, 1], KeyA: [-1, -1], KeyD: [1, -1], KeyW: [0, 1], KeyS: [0, -1] };
