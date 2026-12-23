import { clamp, clamp01, lerp } from '../core/mathx';
import type { Foot, Shot, Technique, Vec2 } from '../core/types';

export interface PathPoint extends Vec2 { /** ms */ t: number }

/** All speeds and lengths are in thumb units: a phone's width, but never more than a thumb can cover on a tablet or desktop. */
const unit = (shortSide: number) => clamp(shortSide, 300, 430);
/** slower than this the finger is resting, units/s */
const RESTING = 0.45;
const MIN_LENGTH = 0.11, WINDOW = 20;
/** units/s: below = a gentle chip when it is also long; above = struck with the laces */
const GENTLE = 1.15, HARD = 4.6;
/** sideways bulge relative to the length. A thumb draws up to 0.08 without meaning it. */
const BENT = 0.115, WAVY = 0.055;

/** The last deliberate movement in a finger path: without the resting before and after it, and from its lowest point. */
function lastStroke(path: readonly PathPoint[], u: number): readonly PathPoint[] {
  const moving = (i: number) => {
    let j = i; while (j > 0 && path[i]!.t - path[j]!.t < WINDOW) j--;
    const dt = path[i]!.t - path[j]!.t;
    return dt > 0 && Math.hypot(path[i]!.x - path[j]!.x, path[i]!.y - path[j]!.y) / u / (dt / 1000) > RESTING;
  };
  let end = path.length - 1; while (end > 0 && !moving(end)) end--;
  // The speed window still sees movement shortly after the finger stopped.
  while (end > 0 && path[end]!.x === path[end - 1]!.x && path[end]!.y === path[end - 1]!.y) end--;
  let from = end; while (from > 0 && moving(from)) from--;
  while (from < end - 1 && path[from]!.x === path[from + 1]!.x && path[from]!.y === path[from + 1]!.y) from++;
  let low = from; for (let i = from; i <= end; i++) if (path[i]!.y >= path[low]!.y) low = i;
  return path.slice(low, end + 1);
}

/** Largest bulge to the right and to the left of the straight line from start to end, relative to its length. */
function bulges(s: readonly PathPoint[], dx: number, dy: number, len: number): { right: number; left: number } {
  let right = 0, left = 0;
  for (const p of s) { const d = ((p.x - s[0]!.x) * -dy + (p.y - s[0]!.y) * dx) / (len * len); right = Math.max(right, d); left = Math.max(left, -d); }
  return { right, left };
}

/**
 * Turns a flick into a kick. Direction = side, length = height, speed = pace, shape = the path of the ball:
 * bent = curl or outside of the boot, S-shaped = knuckleball, short and quick = along the grass, long and gentle = chip.
 */
export function readFlick(path: readonly PathPoint[], shortSide: number, sensitivity: number, foot: Foot): Shot | null {
  if (path.length < 2) return null;
  const u = unit(shortSide), s = lastStroke(path, u);
  if (s.length < 2) return null;
  const a = s[0]!, b = s[s.length - 1]!, dx = b.x - a.x, dy = b.y - a.y, px = Math.hypot(dx, dy);
  if (px < MIN_LENGTH * u || -dy < 0.12 * px) return null;
  const len = (px / u) * sensitivity, speed = len / (Math.max(24, b.t - a.t) / 1000), { right, left } = bulges(s, dx, dy, px);
  // Quick flicks are longer without meaning to be higher.
  const reach = len / (1 + 0.07 * Math.max(0, speed - 2.5));
  const y = clamp(0.22 + (reach - 0.13) * 3.6, 0.15, 2.95);
  // The line drawn from the ball towards the goal, in the perspective of the shooter's camera.
  const x = clamp((dx / -dy) * (1.85 + y), -4.1, 4.1);
  const power = clamp01((speed - 0.5) / (HARD - 1.1)), bend = right - left, inner = foot === 'right' ? 1 : -1;
  const shot = (technique: Technique, aim: Vec2 = { x, y }, p = power, curl = 0): Shot => ({ technique, aim, power: p, curl });
  if (Math.min(right, left) > WAVY) return shot('knuckle', { x, y }, lerp(0.35, 1, power));
  if (Math.abs(bend) > BENT) return shot(Math.sign(bend) === inner ? 'curl' : 'outside', { x, y }, power, Math.sign(bend) * clamp01((Math.abs(bend) - BENT) / 0.16) * 0.7);
  if (speed < GENTLE && len > 0.3) return shot('panenka', { x: x * 0.6, y: clamp(y * 0.7, 0.8, 1.7) }, 0.3);
  if (y < 0.5 && speed > 2.4) return shot('low', { x, y: 0.15 }, clamp01((speed - 2) / 3.5));
  if (speed > HARD) return shot('instep', { x, y }, lerp(0.4, 1, clamp01((speed - HARD) / 3.4)));
  return shot('inside');
}

/** Keys or stick (x right, y up, -1..1) and how long the button was held, seconds. */
export function directionShot(x: number, y: number, held: number, technique: Technique): Shot {
  const height = y > 0.3 ? 1.85 : y < -0.3 ? 0.25 : 0.65, aim = { x: Math.abs(x) < 0.2 ? 0 : Math.sign(x) * lerp(1.7, 2.8, Math.min(1, Math.abs(x))), y: height };
  if (technique === 'panenka') return { technique, aim: { x: aim.x * 0.5, y: 1.2 }, power: 0.3, curl: 0 };
  return { technique, aim: technique === 'low' ? { ...aim, y: 0.15 } : aim, power: clamp01(0.3 + held * 1.5), curl: 0 };
}
