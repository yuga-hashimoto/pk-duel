/**
 * The ways of running up and kicking. A form belongs to a card and never changes.
 *
 * A form is only theatre. It can pick one of the run-ups (which alone decides pace, spread and how long the body hides) and the angle
 * of approach, but never touches `ShooterCues` or where the foot meets the ball. Rabona changes the support position and crossing-leg trajectory, not the aim cues or the simulation's contact time.
 * Everything is a pure function of time: no random numbers, so both phones and the server see the same.
 */
import { bump, lerp, smooth } from '../mathx';
import type { Side } from '../pose';
import type { RunUp } from '../types';

/**
 * What a form may move. Authored for a right-footer. Every call is weighted by the phase it is made in, so arms and trunk
 * are back to the usual swing by t = -0.2 whatever a form does. `jump` and `turn` carry their own timing.
 */
export interface Actor {
  /** seconds to contact */
  readonly t: number;
  /** seconds since the taker appeared, for breathing and bouncing */
  readonly time: number;
  /** the arm and leg beat of the run, -1..1 */
  readonly beat: number;
  /** 0..1 the run-up is being held */
  readonly hold: number;
  /** 0..1 in the air of the hop */
  readonly air: number;
  /** [forward swing, away from the body, elbow]; `exact` keeps the flair of the card out, for hands that must meet */
  arm(side: Side, fwd: number, abd: number, bend: number, w?: number, exact?: boolean): void;
  arms(fwd: number, abd: number, bend: number, w?: number, exact?: boolean): void;
  /** radians: pitch forward, roll to the taker's left */
  chest(pitch: number, roll?: number, w?: number): void;
  head(pitch: number, yaw?: number, roll?: number, w?: number): void;
  /** hips down (negative: up) and to the side, metres; planted feet stay where they are */
  hips(down: number, side?: number, w?: number): void;
  /** raises a foot: metres up and back */
  foot(side: Side, up: number, back?: number, w?: number): void;
  /** heels off the grass, the balls of the feet stay put */
  heels(angle: number, w?: number): void;
  /** the whole body, off the ground */
  jump(height: number): void;
  /** the whole body around its own axis, radians */
  turn(angle: number): void;
}
export type Act = (a: Actor) => void;

export interface Steps {
  /** duration and length of a stride, relative to the usual */
  tempo?: number; len?: number;
  /** metres that every other step strays off the line */
  weave?: number;
  /** metres the feet stand wider apart at the start */
  stance?: number;
  /** a held run-up stops dead instead of dragging */
  freeze?: boolean;
}
/** Multiples of the swing of the technique. Never `open`: that decides where the foot meets the ball. */
export interface SwingScale { back?: number; follow?: number; through?: number; wrap?: number; side?: number; over?: number }
export interface KickForm { /** Low arcade dive to head the stationary penalty ball. */ headStrike?:boolean; /** Strike the ball with the kicking boot crossing behind the opposite support leg. */ crossBehind?: boolean; /** Turn away from the goal and contact the ball with the heel. */ backHeel?: boolean; /** Short, straight jab with the front of the boot, as in futsal. */ toeStrike?: boolean; runUp: RunUp; angle?: number; ritual?: Act; carry?: Act; steps?: Steps; swing?: SwingScale; finish?: Act }

export type FormId =
  | 'classic' | 'sidewinder' | 'crane' | 'robot' | 'spin' | 'whip' | 'prayer'
  | 'statue' | 'sprint' | 'straight' | 'bull' | 'leap' | 'wings'
  | 'stutter' | 'freeze' | 'emperor' | 'drunk'
  | 'skip' | 'floater' | 'dancer' | 'bouncer'
  | 'oneStep' | 'ninja' | 'iai' | 'toePoke' | 'gunslinger' | 'rabona' | 'backheel' | 'divingHeader';

const { abs, max, sin, sign, floor, sqrt, PI } = Math;
/** 0..1 → up and down once over [from, to], flat at both ends */
const arc = (from: number, to: number, t: number) => (t > from && t < to ? sin((PI * (t - from)) / (to - from)) : 0);
/** Holds each value and snaps to the next one. */
const snapped = (n: number, v: (i: number) => number) => { const i = floor(n); return lerp(v(i - 1), v(i), smooth(0, 0.22, n - i)); };
const odd = (i: number) => ((i % 2) + 2) % 2;

const behindBack: Act = (a) => { a.arms(-0.62, -0.16, 0.15, 1, true); a.chest(-0.17); a.head(-0.14); };
const sheathed: Act = (a) => { a.arm('L', -0.15, 0.3, 1.7, 1, true); a.arm('R', 0.55, -0.5, 1.45, 1, true); a.chest(0.2); a.hips(0.06); a.head(0.08); };
const holstered: Act = (a) => { const twitch = 0.08 * sin(a.time * 9); a.arm('L', 0.08, 0.5, 0.35 + twitch); a.arm('R', 0.08, 0.5, 0.35 - twitch); a.head(-0.14); a.chest(-0.04); };
const dance = (a: Actor, beat: number) => {
  const up = 0.5 + 0.5 * sin(beat);
  a.arm('L', 0.3 + 1.2 * up, 0.9 + 0.5 * up, 1.3 - 0.9 * up); a.arm('R', 1.5 - 1.2 * up, 1.4 - 0.5 * up, 0.4 + 0.9 * up);
  a.chest(0, 0.17 * sin(beat)); a.head(0, 0, -0.16 * sin(beat));
};

export const FORMS: Readonly<Record<FormId, KickForm>> = {
  classic: { runUp: 'normal' },
  sidewinder: {
    runUp: 'normal', angle: 0.95, swing: { wrap: 1.4, side: 1.5, follow: 0.95 },
    ritual: (a) => { a.arm('L', 0.1, 0.75, 0.3); a.chest(0.08, 0.1); a.head(0.2); },
    carry: (a) => { a.arm('L', 0.3, 1.15 + 0.1 * a.beat, 0.35); a.arm('R', -0.2 + 0.4 * a.beat, 0.35, 1.1); a.chest(0.1, 0.2); },
    finish: (a) => { a.arm('L', -0.5, 1.2, 0.3); a.arm('R', 1.2, -0.3, 1.1); },
  },
  crane: {
    runUp: 'normal', swing: { follow: 1.4, back: 1.05 },
    ritual: (a) => { const b = sin(a.time * 1.6); a.arms(0.15, 2.35 + 0.08 * b, 0.35); a.foot('R', 0.36, 0.06); a.chest(-0.06, 0.03 * b); a.head(-0.05); },
    carry: (a) => { a.arms(0.1, 1.85 + 0.2 * abs(a.beat), 0.3); a.chest(-0.05); },
    finish: (a) => { a.arms(0.15, 2.3, 0.3); a.chest(-0.1); },
  },
  robot: {
    runUp: 'normal', swing: { wrap: 0.3, side: 0.5, follow: 0.9 },
    ritual: (a) => {
      const n = a.time * 2.2;
      a.arm('L', snapped(n, (i) => (odd(i) ? 1.55 : 0)), 0.15, 1.55, 1, true); a.arm('R', snapped(n, (i) => (odd(i) ? 0 : 1.55)), 0.15, 1.55, 1, true);
      a.head(0, snapped(n, (i) => (odd(i) ? 0.45 : -0.45)));
    },
    carry: (a) => { const s = max(-1, Math.min(1, a.beat * 6)); a.arm('L', -0.75 * s, 0.14, 1.57); a.arm('R', 0.75 * s, 0.14, 1.57); a.chest(-0.08); },
    finish: (a) => { a.arm('L', 1.55, 0.1, 1.57, 1, true); a.arm('R', 0, 1.5, 1.57, 1, true); },
  },
  spin: {
    runUp: 'normal', swing: { wrap: 1.3, follow: 1.05 },
    ritual: (a) => { a.arm('L', 0.9, -0.2, 1.5); a.arm('R', -0.4, 0.7, 0.4); a.head(0.15); },
    carry: (a) => { a.arm('L', 0.75 - 0.2 * a.beat, -0.05, 1.45); a.arm('R', -0.5, 0.95, 0.5); a.chest(0.05, -0.08); },
    finish: (a) => {
      // Off the ground for the whole turn, so no sole is ever twisted on the grass.
      a.jump(0.22 * arc(0.4, 1.12, a.t)); a.turn(2 * PI * smooth(0.5, 1.02, a.t));
      a.arms(0.2, 1.3, 0.5, 1 - smooth(1, 1.4, a.t));
    },
  },
  whip: {
    runUp: 'normal', swing: { back: 1.22, follow: 1.3, through: 1.08, over: 1.6 },
    ritual: (a) => { a.arm('L', 0.3, 0.5, 0.4); a.arm('R', -0.7, 0.3, 0.3); a.chest(0.12); },
    carry: (a) => { a.arm('L', 1.3, 0.9, 0.25); a.arm('R', -1.15, 0.55, 0.2); a.chest(-0.2); },
    finish: (a) => { a.arm('L', -0.7, 1.7, 0.2); a.arm('R', 2.3, 0.25, 0.4); a.chest(0.12, -0.1); },
  },
  prayer: {
    runUp: 'normal',
    ritual: (a) => { a.arms(0.62, -0.2, 2.05, 1, true); a.head(0.45); a.chest(0.14); },
    carry: (a) => { const w = 1 - smooth(-1, -0.62, a.t); a.arms(0.62, -0.2, 2.05, w, true); a.head(0.3, 0, 0, w); },
    finish: (a) => { const w = smooth(0.55, 0.9, a.t); a.arms(2.6, -0.14, 0.45, w, true); a.head(-0.45, 0, 0, w); },
  },

  statue: {
    runUp: 'long', steps: { stance: 0.17 }, swing: { side: 0.7 },
    ritual: (a) => { const breath = sin(a.time * 2.4); a.arms(-0.05, 0.62 + 0.1 * breath, 0.45); a.chest(-0.12 - 0.08 * breath); a.head(-0.08); a.hips(0.02); },
    carry: (a) => { a.arm('L', 0.05 - 0.25 * a.beat, 0.7, 0.55); a.arm('R', 0.05 + 0.25 * a.beat, 0.7, 0.55); a.chest(-0.08); },
    finish: (a) => { a.arms(-0.1, 0.75, 0.5); a.chest(-0.12); },
  },
  sprint: {
    runUp: 'long', steps: { tempo: 0.82 }, swing: { through: 1.08 },
    ritual: (a) => { a.arm('L', 0.95, 0.15, 1.5); a.arm('R', -0.9, 0.2, 1.5); a.chest(0.34); a.head(-0.2); a.hips(0.07); },
    carry: (a) => { a.arm('L', -1.55 * a.beat, 0.14, 1.65); a.arm('R', 1.55 * a.beat, 0.14, 1.65); a.chest(0.26); a.head(-0.12); },
    finish: (a) => { a.arm('L', -0.9, 0.3, 1.5); a.arm('R', 1.3, 0.2, 1.6); a.chest(0.15); },
  },
  straight: {
    runUp: 'long', angle: 0.1, swing: { wrap: 0.2, side: 0.4, through: 1.1 },
    // Sights along one arm before setting off.
    ritual: (a) => { a.arm('R', 1.5, 0.03, 0.02, 1, true); a.arm('L', 0, 0.08, 0.1); a.head(-0.06); },
    carry: (a) => { a.arm('L', -0.35 * a.beat, 0.04, 0.45); a.arm('R', 0.35 * a.beat, 0.04, 0.45); a.chest(0.04); },
    finish: (a) => { a.arms(1.45, 0.08, 0.05); a.chest(0.1); },
  },
  bull: {
    runUp: 'long', steps: { len: 0.92, stance: 0.08 }, swing: { back: 1.1, over: 2 },
    // Paws the grass with the kicking foot before the charge.
    ritual: (a) => { const paw = sin(a.time * 6); a.foot('R', 0.05 + 0.05 * max(0, -paw), 0.16 * paw + 0.1); a.hips(0.13); a.chest(0.62); a.head(-0.5); a.arms(-0.55, 0.6, 1.1); },
    carry: (a) => { a.arm('L', -0.5 - 0.35 * a.beat, 0.55, 1.2); a.arm('R', -0.5 + 0.35 * a.beat, 0.55, 1.2); a.chest(0.48); a.head(-0.38); a.hips(0.05); },
    finish: (a) => { a.chest(0.3); a.head(-0.3); a.arms(-0.6, 0.7, 0.9); },
  },
  leap: {
    runUp: 'long', swing: { follow: 1.25, through: 1.05 },
    ritual: (a) => { a.arms(-0.5, 0.3, 0.6); a.hips(0.09 + 0.02 * sin(a.time * 3)); a.chest(0.25); a.head(-0.15); },
    carry: (a) => { a.arm('L', 0.2 - 1.1 * a.beat, 0.45, 0.8); a.arm('R', 0.2 + 1.1 * a.beat, 0.45, 0.8); a.chest(0.12); },
    finish: (a) => { a.jump(0.44 * arc(0.16, 0.78, a.t)); const w = 1 - smooth(0.6, 0.95, a.t); a.arms(2.45, 0.45, 0.35, w); a.chest(-0.22, 0, w); a.head(-0.3, 0, 0, w); },
  },
  wings: {
    runUp: 'long',
    ritual: (a) => { a.arms(0, 1.05 + 0.3 * sin(a.time * 2), 0.15); a.head(-0.1); },
    carry: (a) => { a.arms(-0.05, 1.55 + 0.06 * a.beat, 0.05); a.chest(0.08, 0.1 * a.beat); },
    finish: (a) => { a.arms(0.1, 1.6, 0.08); a.chest(-0.1, 0.12 * sin(a.t * 3)); },
  },

  stutter: {
    runUp: 'stop', steps: { tempo: 0.6, len: 0.55 }, swing: { back: 0.85 },
    ritual: (a) => { a.foot('R', 0.05 * max(0, sin(a.time * 11))); a.foot('L', 0.05 * max(0, -sin(a.time * 11))); a.arms(0.3, 0.3, 1.9); a.chest(0.14); },
    carry: (a) => { a.arm('L', 0.15 - 0.4 * a.beat, 0.34, 2.05); a.arm('R', 0.15 + 0.4 * a.beat, 0.34, 2.05); a.chest(0.17); a.head(0.12); },
    finish: (a) => { a.arms(0.4, 0.45, 1.8); },
  },
  freeze: {
    runUp: 'stop', steps: { freeze: true },
    ritual: (a) => { a.arms(0, 0.1, 0.06, 1, true); a.chest(-0.03); },
    carry: (a) => {
      a.arm('L', -0.45 * a.beat, 0.2, 0.9); a.arm('R', 0.45 * a.beat, 0.2, 0.9);
      // Locked in mid-stride, stiff as a shop dummy.
      a.arm('L', 1.15, 0.55, 1.55, a.hold, true); a.arm('R', -0.85, 0.7, 0.25, a.hold, true); a.chest(0.14, 0, a.hold);
    },
    finish: (a) => { a.arm('L', 1.15, 0.55, 1.55, 1, true); a.arm('R', -0.85, 0.7, 0.25, 1, true); },
  },
  emperor: {
    runUp: 'stop', steps: { tempo: 1.35, len: 0.72 }, swing: { follow: 0.8, side: 0.7 },
    ritual: behindBack, carry: behindBack,
    finish: (a) => { const w = smooth(0.4, 0.75, a.t); a.arms(-0.62, -0.16, 0.15, w, true); a.chest(-0.2, 0, w); a.head(-0.2, 0, 0, w); },
  },
  drunk: {
    runUp: 'stop', steps: { weave: 0.17 },
    ritual: (a) => { const s = sin(a.time * 2.3); a.chest(0.08, 0.24 * s); a.head(0.15, 0, -0.2 * s); a.hips(0.03, 0.06 * s); a.arm('L', 0.1, 0.45 + 0.25 * s, 0.4); a.arm('R', 0.1, 0.45 - 0.25 * s, 0.4); },
    carry: (a) => { const s = sin(a.time * 5.1); a.chest(0.12, 0.32 * s); a.head(0.1, 0, -0.26 * s); a.arm('L', 0.3 * s, 0.85 + 0.45 * s, 0.6); a.arm('R', -0.3 * s, 0.85 - 0.45 * s, 0.6); },
    finish: (a) => { const s = sin(a.t * 6); a.chest(0.1, 0.22 * s); a.arms(0.2, 0.9, 0.5); },
  },

  skip: {
    runUp: 'hop',
    ritual: (a) => { const s = sin(a.time * 4); a.arm('L', 0.5 * s, 0.25, 0.7); a.arm('R', -0.5 * s, 0.25, 0.7); a.hips(-0.015 * abs(s)); a.heels(0.25 * abs(s)); },
    carry: (a) => { const up = 0.5 + 0.5 * max(-1, Math.min(1, a.beat * 1.6)); a.arm('L', lerp(-0.4, 2.55, up), 0.22, 0.5); a.arm('R', lerp(2.55, -0.4, up), 0.22, 0.5); a.hips(-0.05 * (1 - abs(a.beat))); },
    finish: (a) => { a.arm('R', 2.7, 0.3, 0.2); a.arm('L', -0.3, 0.4, 0.5); },
  },
  floater: {
    runUp: 'hop', swing: { follow: 1.1 },
    ritual: (a) => { a.arms(0.1, 0.5 + 0.12 * sin(a.time * 1.8), 0.25); a.head(-0.18); },
    carry: (a) => {
      // Hangs: the square root makes the body rise early and come down late.
      a.jump(0.17 * sqrt(a.air)); a.arms(0.05, 0.5 + 1.05 * sqrt(a.air), 0.15); a.chest(-0.18 * a.air); a.foot('L', 0.1 * a.air, 0.08); a.foot('R', 0.16 * a.air, 0.1);
    },
    finish: (a) => { a.arms(0.1, 1.15, 0.2); },
  },
  dancer: {
    runUp: 'hop', swing: { wrap: 1.2 },
    ritual: (a) => { const beat = a.time * 5.5; dance(a, beat); a.hips(0.02 + 0.02 * abs(sin(beat)), 0.08 * sin(beat)); },
    carry: (a) => { dance(a, a.time * 9); a.hips(0, 0.05 * sin(a.time * 9)); },
    finish: (a) => { a.arm('L', 2.5, 0.6, 0.3); a.arm('R', 0.3, 1.5, 0.2); a.chest(-0.1, 0.2); },
  },
  bouncer: {
    runUp: 'hop', swing: { back: 0.92 },
    ritual: (a) => { const b = abs(sin(a.time * 7.5)); a.heels(0.65 * b); a.hips(-0.045 * b); a.arms(0.1, 0.3 + 0.12 * b, 0.55 - 0.3 * b); },
    carry: (a) => { a.hips(-0.055 * abs(a.beat)); a.arm('L', 0.2 - 0.5 * a.beat, 0.55, 1.3); a.arm('R', 0.2 + 0.5 * a.beat, 0.55, 1.3); },
    finish: (a) => { a.jump(0.09 * abs(sin(PI * 2.6 * max(0, a.t - 0.5))) * (1 - smooth(1.2, 1.6, a.t))); a.arms(0.5, 0.6, 1.4); },
  },

  oneStep: {
    runUp: 'short', swing: { back: 0.78, follow: 0.8 },
    // Nothing at all before the kick: not even a breath.
    ritual: (a) => { a.arms(0.02, 0.07, 0.05, 1, true); a.head(0.38); },
    carry: (a) => { a.arms(0.02, 0.07, 0.05, 1, true); a.head(0.28); },
    finish: (a) => { const w = smooth(0.4, 0.8, a.t); a.arms(0.02, 0.09, 0.08, w); },
  },
  ninja: {
    runUp: 'short', steps: { tempo: 0.8 }, swing: { side: 1.3, follow: 0.85 },
    ritual: (a) => { a.arms(0.75, -0.3, 2.1, 1, true); a.hips(0.17); a.chest(0.32); a.head(-0.2); },
    carry: (a) => { a.arms(-1.25, 0.28, 0.08); a.hips(0.14); a.chest(0.55); a.head(-0.45); },
    finish: (a) => { a.arms(-1.1, 0.45, 0.1); a.chest(0.3); a.hips(0.08); },
  },
  iai: {
    runUp: 'short', swing: { wrap: 1.2, through: 1.1 },
    ritual: sheathed, carry: sheathed,
    // One cut, then the blade stays out.
    finish: (a) => { const cut = smooth(0.18, 0.3, a.t); a.arm('L', -0.15, 0.3, 1.7, 1, true); a.arm('R', lerp(0.55, 0.95, cut), lerp(-0.5, 1.65, cut), lerp(1.45, 0.02, cut), 1, true); a.chest(0.2 - 0.24 * cut); },
  },
  toePoke: {
    runUp: 'short', toeStrike:true, swing: { back: 0.5, follow: 0.4, through: 0.62, wrap: 0.4, side: 0.3, over: 2.2 },
    ritual: (a) => { a.arms(0.35, 0.28, 0.9); a.chest(0.2); a.head(0.3); a.hips(0.03); },
    carry: (a) => { a.arm('L', 0.35 - 0.25 * a.beat, 0.3, 0.9); a.arm('R', 0.35 + 0.25 * a.beat, 0.3, 0.9); a.chest(0.22); },
    finish: (a) => { a.arms(0.6, 0.7, 0.7); a.chest(0.08); },
  },
  divingHeader: {runUp:'normal',angle:.12,headStrike:true},
  backheel: {
    runUp: 'normal', angle: 0.42, backHeel:true, steps: { len:0.63, stance:0.08 },
    ritual: a => { a.arm('L',0.2,0.7,0.6); a.arm('R',0.05,0.3,0.7); a.head(-0.12); },
    carry: a => { a.arm('L',0.1,1.1,0.55); a.arm('R',0.2,1.15,0.45); a.chest(-0.08,0.18); },
    finish: a => { a.arms(0.12,0.8,0.5); a.chest(0.08); },
  },
  rabona: {
    runUp: 'normal', angle: 0.22, crossBehind:true, steps: { len: 0.84, stance: 0.1 },
    ritual: a => { a.arms(-0.22, 0.85, 0.3); a.chest(0.12,-0.15); a.head(0.2); },
    carry: a => { a.arm('L', 0.05, 1.4, 0.22); a.arm('R', 0.1, 1.25, 0.28); a.chest(0.18,-0.25); },
    finish: a => { a.arms(0.15, 1.25, 0.35); a.chest(-0.16,-0.15); },
  },
  gunslinger: {
    runUp: 'short', steps: { stance: 0.11 }, swing: { side: 0.8 },
    ritual: holstered, carry: holstered,
    finish: (a) => { const shot = smooth(0.25, 0.42, a.t), kickback = bump(0.6, 0.85, a.t); a.arm('R', lerp(0.08, 1.5, shot) + 0.5 * kickback, lerp(0.5, 0.02, shot), lerp(0.35, 0.02, shot) + 0.6 * sign(kickback) * kickback, 1, true); a.arm('L', 0.08, 0.5, 0.35); },
  },
};

export const FORM_ORDER = [
  'classic', 'sidewinder', 'crane', 'robot', 'spin', 'whip', 'prayer', 'statue', 'sprint', 'straight', 'bull', 'leap', 'wings',
  'stutter', 'freeze', 'emperor', 'drunk', 'skip', 'floater', 'dancer', 'bouncer', 'oneStep', 'ninja', 'iai', 'toePoke', 'gunslinger', 'rabona', 'backheel', 'divingHeader',
] as const satisfies readonly FormId[];

/** 0.75..1.15 from the card's id: two cards with the same form do not move quite alike. */
export function flairOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return 0.75 + (((h >>> 0) % 1000) / 999) * 0.4;
}
