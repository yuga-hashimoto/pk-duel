import { describe, expect, it } from 'vitest';
import type { Shot } from '../core/types';
import { directionShot, readDrag, readFlick, type PathPoint } from './flick';

/** A flick as a finger makes it: easing out of rest, sampled at 120 Hz. `bow` bulges to the right, `wave` is an S. */
function draw(o: { deg?: number; len: number; ms: number; bow?: number; wave?: number; rest?: number; tail?: number; pull?: number }): PathPoint[] {
  const a = ((o.deg ?? 0) * Math.PI) / 180, out: PathPoint[] = [], at = (u: number) => {
    const s = Math.sin((u * Math.PI) / 2) ** 1.4, d = s * o.len, side = ((o.bow ?? 0) * Math.sin(Math.PI * s) + (o.wave ?? 0) * Math.sin(2 * Math.PI * s)) * o.len;
    return { x: 200 + Math.sin(a) * d + Math.cos(a) * side, y: 600 - Math.cos(a) * d + Math.sin(a) * side };
  };
  let t = 0;
  for (; t < (o.rest ?? 0); t += 16) out.push({ x: 200, y: 600, t });
  if (o.pull) for (let i = 0; i < 8; i++, t += 8) out.push({ x: 200, y: 600 - o.pull + (o.pull * i) / 8, t });
  for (let i = 0; i <= o.ms / 8; i++, t += 8) out.push({ ...at(Math.min(1, (i * 8) / o.ms)), t });
  const end = out[out.length - 1]!;
  for (let i = 0; i < (o.tail ?? 0) / 16; i++, t += 16) out.push({ ...end, t });
  return out;
}
const read = (o: Parameters<typeof draw>[0], foot: 'right' | 'left' = 'right'): Shot => readFlick(draw(o), 375, 1, foot)!;

describe('one flick decides the whole kick', () => {
  it('direction gives the side, straight up is the middle', () => {
    expect(Math.abs(read({ len: 130, ms: 120 }).aim.x)).toBeLessThan(0.1);
    expect(read({ deg: 45, len: 130, ms: 120 }).aim.x).toBeGreaterThan(2.2); expect(read({ deg: -45, len: 130, ms: 120 }).aim.x).toBeLessThan(-2.2);
    expect(read({ deg: 25, len: 130, ms: 120 }).aim.x).toBeLessThan(read({ deg: 40, len: 130, ms: 120 }).aim.x);
  });
  it('length gives the height: short stays low, long goes up, too long flies over', () => {
    const y = [70, 130, 200, 260].map((len) => read({ deg: 30, len, ms: len }).aim.y);
    expect([...y].sort((a, b) => a - b)).toEqual(y); expect(y[0]!).toBeLessThan(0.7); expect(y[2]!).toBeGreaterThan(1.3); expect(read({ len: 370, ms: 280 }).aim.y).toBeGreaterThan(2.5);
  });
  it('speed gives the pace, and a hard flick becomes a power shot', () => {
    expect(read({ deg: 30, len: 140, ms: 170 }).power).toBeGreaterThan(read({ deg: 30, len: 140, ms: 260 }).power);
    expect(read({ deg: 30, len: 140, ms: 120 }).technique).toBe('inside'); expect(read({ deg: 30, len: 190, ms: 60 }).technique).toBe('instep');
  });
  it('shape gives the kind of kick, mirrored for a left foot', () => {
    expect(read({ deg: -30, len: 150, ms: 130, bow: 0.2 }).technique).toBe('curl'); expect(read({ deg: 30, len: 150, ms: 130, bow: -0.2 }).technique).toBe('outside');
    expect(read({ deg: -30, len: 150, ms: 130, bow: 0.2 }, 'left').technique).toBe('outside'); expect(read({ deg: 30, len: 150, ms: 130, bow: -0.2 }, 'left').technique).toBe('curl');
    expect(read({ deg: 20, len: 170, ms: 150, wave: 0.12 }).technique).toBe('knuckle');
    expect(read({ deg: 30, len: 62, ms: 50 }).technique).toBe('low'); expect(read({ len: 170, ms: 520 }).technique).toBe('panenka');
  });
  it('a natural thumb arc is still a straight kick', () => { for (const bow of [-0.07, 0.07]) expect(read({ deg: 30, len: 140, ms: 130, bow }).technique).toBe('inside'); });
  it('resting, pulling back first or stopping before lifting does not change the kick', () => {
    const plain = read({ deg: 35, len: 140, ms: 130 });
    for (const o of [{ rest: 900 }, { tail: 90 }, { pull: 40 }]) { const s = read({ deg: 35, len: 140, ms: 130, ...o }); expect(s.technique).toBe(plain.technique); expect(Math.abs(s.aim.x - plain.aim.x), JSON.stringify(o)).toBeLessThan(0.45); expect(Math.abs(s.power - plain.power), JSON.stringify(o)).toBeLessThan(0.2); }
  });
  it('taps, trembling and downward strokes are not kicks', () => {
    expect(readFlick([], 375, 1, 'right')).toBeNull(); expect(readFlick(draw({ len: 20, ms: 60 }), 375, 1, 'right')).toBeNull(); expect(readFlick(draw({ deg: 180, len: 150, ms: 100 }), 375, 1, 'right')).toBeNull();
  });
  it('a flat swipe goes to the corner on that side instead of being ignored', () => {
    for (const deg of [80, 90, 100]) { const r = read({ deg, len: 130, ms: 120 }), l = read({ deg: -deg, len: 130, ms: 120 }); expect(r.aim.x, `${deg}`).toBeGreaterThan(3); expect(r.aim.x).toBeLessThan(3.66); expect(l.aim.x).toBeCloseTo(-r.aim.x, 5); }
  });
  it('a slow swipe is a soft ball and not a chip; a short one rolls', () => {
    const slow = read({ deg: 30, len: 140, ms: 900 }); expect(slow.technique).toBe('inside'); expect(slow.power).toBeLessThan(0.05);
    expect(read({ deg: 30, len: 62, ms: 260 })).toMatchObject({ technique: 'low', aim: { y: 0.15 } });
  });
  it('pace follows the finger all the way down, one way only', () => {
    // A finger at an even speed, so that the speed is exactly what the sweep says (units of 375 px per second).
    const even = (v: number, len = 150) => { const ms = (len / 375 / v) * 1000, n = Math.ceil(ms / 8); return Array.from({ length: n + 1 }, (_, i) => ({ x: 200, y: 600 - (len * i) / n, t: (ms * i) / n })); };
    let last = 0;
    for (let v = 0.2; v < 6; v += 0.05) { const s = readFlick(even(v), 375, 1, 'right')!; expect(s, `${v}`).not.toBeNull(); if (s.technique === 'panenka') continue; const p = s.technique === 'instep' ? Math.max(last, s.power) : s.power; expect(p, `${v}`).toBeGreaterThanOrEqual(last - 1e-9); last = p; }
    expect(readFlick(even(0.2), 375, 1, 'right')!.power).toBe(0); expect(readFlick(even(0.4), 375, 1, 'right')!.power).toBe(0);
    expect(readFlick(even(0.8), 375, 1, 'right')!.power).toBeGreaterThan(0.05); expect(readFlick(even(0.8), 375, 1, 'right')!.power).toBeLessThan(0.15);
  });
  it('drawn, stopped and let go is aiming, as before', () => {
    const path = [...draw({ deg: 40, len: 150, ms: 200 }), ...draw({ deg: -40, len: 150, ms: 200 }).slice(-1).map((p) => ({ ...p, t: 900 }))]; expect(readDrag(path, 375, 1)!.aim.x).toBeLessThan(-1.5); expect(readDrag(path.slice(0, 2), 375, 1)).toBeNull();
  });
  it('keys and sticks: direction places it, holding longer hits it harder', () => {
    expect(directionShot(1, 1, 0.1, 'curl').aim.x).toBeGreaterThan(2.4); expect(directionShot(1, 1, 0.1, 'curl').aim.y).toBeGreaterThan(1.5); expect(directionShot(0, 0, 0.1, 'inside').aim.x).toBe(0);
    expect(directionShot(-1, 0, 0.5, 'inside').power).toBeGreaterThan(directionShot(-1, 0, 0.1, 'inside').power);
  });
});

describe('a line from the ball to the goal', () => {
  // 40 px = 1 m; the ball at 200/600, the goal line 240 px above it
  const sight = { ball: { x: 200, y: 600 }, goal: (p: { x: number; y: number }) => ({ x: (p.x - 200) / 40, y: (360 - p.y) / 40 }) };
  /** straight from the ball (plus dx) to a spot in the goal, in so many ms */
  const line = (x: number, y: number, ms: number, dx = 0, bow = 0) => { const n = Math.ceil(ms / 8), tx = 200 + x * 40, ty = 360 - y * 40; return Array.from({ length: n + 1 }, (_, i) => ({ x: 200 + dx + (tx - 200 - dx) * (i / n) + bow * Math.sin((Math.PI * i) / n), y: 600 + (ty - 600) * (i / n), t: i * 8 })); };
  const hit = (...a: Parameters<typeof line>) => readFlick(line(...a), 375, 1, 'right', sight)!;
  it('means exactly the spot where it ends, however fast, and whatever the sensitivity is', () => {
    for (const [x, y] of [[3.2, 0.4], [-3.2, 2.1], [0, 1.2], [-1.5, 0.8], [2.8, 2.7]] as const) for (const ms of [90, 160, 300]) { const s = hit(x, y, ms); expect(s.aim.x, `${x} ${y} ${ms}`).toBeCloseTo(x, 1); if (s.technique !== 'low') expect(s.aim.y).toBeCloseTo(y, 1); }
    expect(readFlick(line(2, 1, 160), 375, 0.6, 'right', sight)!.aim).toEqual(readFlick(line(2, 1, 160), 375, 1.6, 'right', sight)!.aim);
    expect(readDrag(line(-2, 1.5, 2000), 375, 1, sight)!.aim.x).toBeCloseTo(-2, 1);
  });
  it('is still hard, bent, gentle or low as the finger was', () => {
    expect(hit(2.5, 1.2, 60).technique).toBe('instep'); expect(hit(2.5, 1.2, 60).power).toBeGreaterThan(hit(2.5, 1.2, 200).power); expect(hit(2.5, 1.2, 180).technique).toBe('inside'); expect(hit(2.5, 0.2, 110).technique).toBe('low');
    expect(hit(0, 1.4, 600).technique).toBe('panenka'); expect(hit(2.8, 1.4, 600).technique).toBe('inside'); expect(hit(-2.5, 1.2, 180, 0, 60).technique).toBe('curl'); expect(hit(-2.5, 1.2, 180, 0, 60).aim.x).toBeCloseTo(-2.5, 1);
  });
  it('flung far over the goal goes where it passed through it', () => { const s = hit(4, 8, 120); expect(s.aim.y).toBeGreaterThan(1.7); expect(s.aim.y).toBeLessThan(2); expect(s.aim.x).toBeGreaterThan(1.8); expect(s.aim.x).toBeLessThan(2.5); });
  it('elsewhere, or lifted long before the goal, it is a flick as before', () => {
    const far = line(2, 1, 160).map((p) => ({ ...p, y: p.y + 120 })); expect(readFlick(far, 375, 1, 'right', sight)).toEqual(readFlick(far, 375, 1, 'right')); const short = draw({ deg: 30, len: 130, ms: 120 }); expect(readFlick(short, 375, 1, 'right', sight)).toEqual(readFlick(short, 375, 1, 'right'));
  });
});
