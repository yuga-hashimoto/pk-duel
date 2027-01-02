import { GENTLE_POWER } from '../core/kick';
import { clamp, clamp01, lerp } from '../core/mathx';
import type { Foot, Shot, Technique, Vec2 } from '../core/types';

export interface PathPoint extends Vec2 { /** ms */ t: number }

/** All speeds and lengths are in thumb units: a phone's width, but never more than a thumb can cover on a tablet or desktop. */
const unit = (shortSide: number) => clamp(shortSide, 300, 430);
/** slower than this the finger is resting, units/s */
const RESTING = 0.45;
const MIN_LENGTH = 0.07, WINDOW = 20;
/** units/s: below = a gentle chip when it is also long; above = struck with the laces */
const GENTLE = 1.05, HARD = 4.6;
/** units/s: slower still is somebody who takes aim, not a chip */
const AIMED = 0.55;
/** units/s: at this speed and below the ball is as slow as it gets */
const CRAWL = 0.4;
/** units/s: below this a finger that is still on its way when it lifts has not stopped, it is only very slow */
const CREEPING = 0.15;
/** a gentle line has to be this long to be a chip */
const CHIP_LENGTH = 0.42;
/** a stroke may fall by this much of its length and still be a kick to that side */
const DOWN = 0.35;
/** metres from the middle: from here on the line has to turn much further for the same step to the side; and the widest aim */
const CORNER = 3.1, CORNER_MAX = 3.6;
/** What the shooter sees, CSS pixels: a line drawn from the ball to a spot in the goal means exactly that spot. */
export interface Sight { ball: Vec2; /** metres in the plane of the goal */ goal(p: Vec2): Vec2 }
/** thumb units around the ball in which such a line begins; and how much longer it is than a flick somewhere else, which says how hard */
const AT_BALL = 0.2, LONGER = 1.5;
/** metres: a line that ends this high is a fling through the goal, and means the height at which most people aim */
const FLUNG = 3.3, THROUGH = 1.9;
/** metres below the goal line in the picture: a line that ends lower was not drawn to the goal */
const SHORT = -0.5;
/** a gentle line is a chip only towards the middle */
const CHIP_X = 1.2;
/** sideways bulge relative to the length. A thumb draws up to 0.08 without meaning it. */
const BENT = 0.115, WAVY = 0.055;

/** The last deliberate movement in a finger path: without the resting before and after it, and from its lowest point. */
export function lastStroke(path: readonly PathPoint[], u: number, resting = RESTING): readonly PathPoint[] {
  // Hardware coalescing can produce many samples with the same timestamp.
  // For a long ordered path, moving() is queried from right to left, so its
  // 20ms boundary can only move backwards. Preserve the original scan for
  // short gestures and out-of-order/invalid timestamps.
  const ordered=path.length>64&&path.every((p,i)=>Number.isFinite(p.t)&&(i===0||p.t>=path[i-1]!.t));
  let boundary=path.length-1;
  const moving = (i: number) => {
    const current=path[i]!;
    let j=ordered?Math.min(i,boundary):i;
    while (j > 0 && current.t - path[j]!.t < WINDOW) j--;
    if(ordered)boundary=j;
    const previous=path[j]!,dt=current.t-previous.t;
    return dt > 0 && Math.hypot(current.x-previous.x,current.y-previous.y) / u / (dt / 1000) > resting;
  };
  let end = path.length - 1; while (end > 0 && !moving(end)) end--;
  // The speed window still sees movement shortly after the finger stopped.
  while (end > 0 && path[end]!.x === path[end - 1]!.x && path[end]!.y === path[end - 1]!.y) end--;
  let from = end; while (from > 0 && moving(from)) from--;
  while (from < end - 1 && path[from]!.x === path[from + 1]!.x && path[from]!.y === path[from + 1]!.y) from++;
  let low = from; for (let i = from; i <= end; i++) if (path[i]!.y >= path[low]!.y) low = i;
  // Whoever pulls back first starts at the bottom; a flat stroke has no bottom worth the name.
  const far = (i: number) => Math.hypot(path[end]!.x - path[i]!.x, path[end]!.y - path[i]!.y);
  return path.slice(far(low) > far(from) * 0.6 ? low : from, end + 1);
}

/** The stroke of a kick. A very slow swipe is nearly all "resting": it counts when the finger lifts on the move. */
function stroke(path: readonly PathPoint[], u: number): readonly PathPoint[] {
  const quick = lastStroke(path, u), last = path[path.length - 1]!;
  let i = path.length - 1; while (i > 0 && last.t - path[i]!.t < 100) i--;
  const before = path[i]!;
  if (Math.hypot(last.x - before.x, last.y - before.y) / u <= CREEPING * (last.t - before.t) / 1000) return quick;
  const slow = lastStroke(path, u, CREEPING), reach = (s: readonly PathPoint[]) => s.length < 2 ? 0 : Math.hypot(s[s.length - 1]!.x - s[0]!.x, s[s.length - 1]!.y - s[0]!.y);
  return reach(quick) < reach(slow) / 2 && reach(slow) / u <= AIMED * (slow[slow.length - 1]!.t - slow[0]!.t) / 1000 ? slow : quick;
}
/** Pace follows the finger all the way down: 0 = crawling. */
function powerOf(speed: number): number {
  const power = (v: number) => (v - 0.5) / (HARD - 1.1), soft = 0.5 + GENTLE_POWER * (HARD - 1.1);
  return speed >= soft ? clamp01(power(speed)) : GENTLE_POWER * clamp01((speed - CRAWL) / (soft - CRAWL));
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
export function readFlick(path: readonly PathPoint[], shortSide: number, sensitivity: number, foot: Foot, sight: Sight | null = null): Shot | null {
  if (path.length < 2) return null;
  const u = unit(shortSide), s = stroke(path, u);
  if (s.length < 2) return null;
  const a = s[0]!, b = s[s.length - 1]!, dx = b.x - a.x, dy = b.y - a.y, px = Math.hypot(dx, dy);
  if (px < MIN_LENGTH * u || dy > DOWN * px) return null;
  const spot = spotted(a, b, u, sight), len = spot ? px / u / LONGER : (px / u) * sensitivity, speed = len / (Math.max(24, b.t - a.t) / 1000), { right, left } = bulges(s, dx, dy, px);
  // Quick flicks are longer without meaning to be higher.
  const reach = len / (1 + 0.07 * Math.max(0, speed - 2.5));
  const { x, y } = spot ?? aimed(dx, dy, reach);
  const power = powerOf(speed), bend = right - left, inner = foot === 'right' ? 1 : -1;
  const shot = (technique: Technique, aim: Vec2 = { x, y }, p = power, curl = 0): Shot => ({ technique, aim, power: p, curl });
  if (speed <= AIMED || (speed < GENTLE && (spot ? Math.abs(x) > CHIP_X : len <= CHIP_LENGTH))) return y < 0.5 ? shot('low', { x, y: 0.15 }) : shot('inside');
  if (Math.min(right, left) > WAVY) return shot('knuckle', { x, y }, lerp(0.35, 1, power));
  if (Math.abs(bend) > BENT) return shot(Math.sign(bend) === inner ? 'curl' : 'outside', { x, y }, power, Math.sign(bend) * clamp01((Math.abs(bend) - BENT) / 0.16) * 0.7);
  if (speed < GENTLE) return shot('panenka', { x: spot ? x : x * 0.6, y: clamp(y * 0.7, 0.8, 1.7) }, 0.3);
  if (y < 0.5 && speed > 2.4) return shot('low', { x, y: 0.15 }, clamp((speed - 2) / 3.5, GENTLE_POWER, 1));
  if (speed > HARD) return shot('instep', { x, y }, lerp(0.4, 1, clamp01((speed - HARD) / 3.4)));
  return shot('inside');
}

/** The spot in the goal that a line from the ball points at; null when it does not begin at the ball. */
function spotted(a: Vec2, b: Vec2, u: number, sight: Sight | null): Vec2 | null {
  if (!sight || Math.hypot(a.x - sight.ball.x, a.y - sight.ball.y) > AT_BALL * u) return null;
  let p = sight.goal(b);
  if (p.y > FLUNG) { // the same line, followed only as far as the goal
    let near = 0, far = 1; for (let i = 0; i < 12; i++) { const k = (near + far) / 2; if (sight.goal({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }).y > THROUGH) far = k; else near = k; }
    p = sight.goal({ x: lerp(a.x, b.x, near), y: lerp(a.y, b.y, near) });
  }
  // Lifted long before the goal, it is a flick like any other.
  return p.y < SHORT ? null : { x: clamp(p.x, -CORNER_MAX, CORNER_MAX), y: clamp(p.y, 0.15, 2.95) };
}
/** Pace of a kick that was drawn, corrected and let go: speed of the finger says nothing then. */
const CAREFUL = 0.5;
/** Length of the line = height; its direction = side, as drawn from the ball towards the goal in the perspective of the shooter's camera. */
function aimed(dx: number, dy: number, reach: number): Vec2 {
  const y = clamp(0.22 + (reach - 0.13) * 3.6, 0.15, 2.95);
  // However flat the line, it means the corner: beyond the post is only reached by scatter.
  const x = (dx / Math.max(-dy, 0.12 * Math.hypot(dx, dy))) * (1.85 + y), wide = Math.abs(x);
  return { x: Math.sign(x) * (wide < CORNER ? wide : Math.min(CORNER_MAX, CORNER + (wide - CORNER) * 0.4)), y };
}
/** Before the run-up there is time to take aim: draw, stop, correct, let go. What counts is the line from the first point to the last. */
export function readDrag(path: readonly PathPoint[], shortSide: number, sensitivity: number, sight: Sight | null = null): Shot | null {
  const a = path[0], b = path[path.length - 1]; if (!a || !b) return null;
  const u = unit(shortSide), dx = b.x - a.x, dy = b.y - a.y, px = Math.hypot(dx, dy);
  return px < MIN_LENGTH * u || dy > DOWN * px ? null : { technique: 'inside', aim: spotted(a, b, u, sight) ?? aimed(dx, dy, (px / u) * sensitivity), power: CAREFUL, curl: 0 };
}

/** Keys or stick (x right, y up, -1..1) and how long the button was held, seconds. */
export function directionShot(x: number, y: number, held: number, technique: Technique): Shot {
  const height = y > 0.3 ? 1.85 : y < -0.3 ? 0.25 : 0.65, aim = { x: Math.abs(x) < 0.2 ? 0 : Math.sign(x) * lerp(1.7, 2.8, Math.min(1, Math.abs(x))), y: height };
  if (technique === 'panenka') return { technique, aim: { x: aim.x * 0.5, y: 1.2 }, power: 0.3, curl: 0 };
  return { technique, aim: technique === 'low' ? { ...aim, y: 0.15 } : aim, power: clamp01(0.3 + held * 1.5), curl: 0 };
}
