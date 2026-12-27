import { Quaternion, Vector3 } from 'three';
import { MAGNUS } from '../ball';
import { GRAVITY, KEEPER_Z } from '../constants';
import { approach, bump, clamp, clamp01, damp, easeOut, lerp, smooth } from '../mathx';
import { ANKLE_H, ARM, LEG, PoseBuilder, createPose, scalePose, type Side } from '../pose';
import type { KeeperCues, Pose, Vec2, Vec3 } from '../types';
import { armBlend } from './shooterMotion';

/** How a goalkeeper waits: every value is visible, none of them says where the dive goes. */
export interface Stance {
  /** half distance between the feet */
  width: number;
  /** hip height while waiting */
  height: number;
  /** resting arms: forward swing, spread, elbow bend */
  arms: readonly [number, number, number];
  /** sideways rocking, bouncing height, and how much the arms wave */
  sway: number; hop: number; wave: number;
  /** wobbling knees */
  jelly: number;
}
export const STANCES = {
  classic: { width: 0.27, height: 0.76, arms: [0.42, 0.52, 1.25], sway: 1, hop: 1, wave: 0, jelly: 0 },
  statue: { width: 0.2, height: 0.84, arms: [0.12, 0.3, 0.45], sway: 0.25, hop: 0, wave: 0, jelly: 0 },
  giant: { width: 0.36, height: 0.77, arms: [0.3, 1.3, 0.2], sway: 0.5, hop: 0.2, wave: 0.12, jelly: 0 },
  dancer: { width: 0.25, height: 0.77, arms: [0.35, 0.75, 0.9], sway: 4.2, hop: 1.6, wave: 0.35, jelly: 1 },
  spring: { width: 0.3, height: 0.7, arms: [0.55, 0.62, 1.05], sway: 0.8, hop: 3.6, wave: 0, jelly: 0 },
  wall: { width: 0.38, height: 0.7, arms: [0.25, 0.95, 0.35], sway: 0.3, hop: 0.1, wave: 0, jelly: 0 },
  gunslinger: { width: 0.26, height: 0.8, arms: [0.05, 0.42, 0.35], sway: 0.6, hop: 0.5, wave: 0, jelly: 0 },
  cross: { width: 0.13, height: 0.85, arms: [0.05, 1.55, 0.05], sway: 0.5, hop: 0, wave: 0, jelly: 0 },
  sumo: { width: 0.42, height: 0.66, arms: [0.75, 0.6, 0.9], sway: 0.9, hop: 0, wave: 0, jelly: 0 },
  beckon: { width: 0.24, height: 0.78, arms: [1.5, 0.5, 1.7], sway: 1, hop: 0.6, wave: 0.55, jelly: 0 },
  crouch: { width: 0.36, height: 0.64, arms: [0.85, 0.7, 0.75], sway: 1.8, hop: 0.8, wave: 0, jelly: 0 },
  prayer: { width: 0.2, height: 0.83, arms: [0.95, 0.25, 1.75], sway: 0.5, hop: 0.3, wave: 0.1, jelly: 0 },
  windmill: { width: 0.24, height: 0.79, arms: [1.75, 0.85, 0.5], sway: 1.6, hop: 2.4, wave: 1, jelly: 0.2 },
} as const satisfies Record<string, Stance>;
export type StanceName = keyof typeof STANCES;

export interface KeeperBody {
  reach: number; spring: number;
  /** how much faster than usual a dive gets there; 1 = usual */
  quick: number;
  /** body height relative to 1.83 m */
  scale: number;
  stance: Stance;
  /** where the keeper stands on the line, world x */
  offset: number;
  /** 0..1 how far the hands follow the bend of a spinning ball instead of a straight line */
  readsBend: number;
  /** 0..1 how much of their range the hands lose to a ball that swerves hard */
  fooled: number;
}
/** How the ball is met. */
export type SaveKind = 'dive' | 'stretch' | 'spread' | 'block';
export interface CommitOptions {
  /** seconds of visible loading before the feet push off */
  load: number;
  /** amplitude of the load (difficulty tell) */
  tell: number;
  /** when the ball is expected at the goal; an early dive is paced towards it instead of flying past */
  arrive?: number;
  /** shift the weight now but push off on time, up to this many seconds of load */
  maxLoad?: number;
}
export type FeintKind = 'lean' | 'step' | 'arms' | 'bounce';
export type KeeperPhase = 'set' | 'load' | 'flight' | 'land' | 'recover';
export type KeeperMood = 'none' | 'celebrate' | 'dejected';
export type KeeperCelebration = 'fists' | 'roar' | 'point' | 'calm';

interface Dive {
  /** world metres */
  target: Vec2;
  /** the same point for a 1.83 m body */
  goal: Vec2; kind: SaveKind;
  load: number; tell: number;
  start: number; launch: number; reach: number; land: number;
  dir: -1 | 0 | 1; grounded: boolean;
  from: Vector3; vel: Vector3; tilt: number;
  /** hips at the save, and the shortest flight that gets there */
  hips: Vec2; quickest: number; timed: boolean;
  /** the body goes straight behind a ball that is already in the air */
  square?: boolean;
}
interface Feint { kind: FeintKind; dir: -1 | 1; strength: number; start: number; dur: number }

const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0), AZ = new Vector3(0, 0, 1);
const LYING_H = 0.2;
const SET_H = 0.76, LAUNCH_H = 0.61;
/** rad/s of side spin that count as a full curl */
const SWERVE = 60;
const TOE = new Vector3(0, -0.055, 0.14);
/** Hand centre (palm) beyond the wrist. */
export const PALM = 0.09;
const SPAN = 0.5 + ARM + PALM; // hips to palms with the arms overhead
/** metres to either side of the body, and the shortest crouch in seconds: how far and how quickly a keeper on his feet meets a ball */
const FRONT = 0.85, CROUCH = 0.06;
/** seconds the hands are there before the ball */
const READY = 0.03;
/** in front of the goal line: where the hands of a keeper on his feet meet the ball */
export const HANDS_Z = KEEPER_Z + 0.4;
/** low and close: the body drops into a star, otherwise it stays upright */
const starSave = (rel: number, ty: number): boolean => ty < 0.85 && Math.abs(rel) < 0.95;
const upTime = (ty: number): number => 0.2 + 0.1 * smooth(1.2, 2.3, ty);
const SPREAD_T = 0.24;

const q = new Quaternion(), q2 = new Quaternion(), v = new Vector3(), v2 = new Vector3(), sh = new Vector3();

/**
 * Goalkeeper body, facing +z. All side values are world x (+x = shooter's right).
 * Real dives always show the same chain: hips shift and drop, near foot steps out and turns, far leg loads, launch.
 * Feints only move shoulders, eyes, arms and a little weight - they cannot load the leg.
 */
export class KeeperMotion {
  readonly pose: Pose = createPose();
  readonly cues: KeeperCues = { weightShift: 0, hipDrop: 0, pushLegLoad: 0, shoulderLean: 0, gazeYaw: 0, armSpread: 0, stepPhase: 0, footTurn: 0 };
  phase: KeeperPhase = 'set';
  mood: KeeperMood = 'none';
  t = -5;
  dive: Dive | null = null;
  /** the ball was caught: it is carried in front of the chest from now on */
  holding = false;

  private readonly b = new PoseBuilder();
  private readonly body: KeeperBody;
  private feintNow: Feint | null = null;
  private clock = 0;
  private moodT = 0;
  private baseX = 0; private shuffle = 0;
  /** 1 = full show between the kicks, fades when the run-up gets serious */
  show = 1;
  private readonly g: number;
  private readonly magnet = new Vector3();
  private readonly footL = new Vector3(); private readonly footR = new Vector3();
  private magnetLimit = 0;

  constructor(body: Partial<KeeperBody> = {}, private readonly seedPhase = 0, private readonly celebration: KeeperCelebration = 'fists') {
    this.body = { reach: 1, spring: 1, quick: 1, scale: 1, stance: STANCES.classic, offset: 0, readsBend: 0, fooled: 0, ...body };
    this.g = GRAVITY / this.body.scale; this.baseX = this.shuffle = this.body.offset / this.body.scale;
    this.solve(0);
  }

  /** Small lateral repositioning on the line while waiting. */
  shuffleTo(x: number): void { if (!this.dive) this.shuffle = clamp(x / this.body.scale, -0.7, 0.7); }

  feint(kind: FeintKind, dir: -1 | 1, strength: number): boolean {
    if (this.dive || this.feintNow) return false;
    this.feintNow = { kind, dir, strength: clamp01(strength), start: this.t, dur: lerp(0.3, 0.44, clamp01(strength)) };
    return true;
  }

  /** Starts the dive; visible on the very next step. Later calls are ignored: no take-backs. */
  commit(target: Vec2, opt: CommitOptions, magnetLimit = 0): void {
    if (this.dive) return;
    this.magnetLimit = magnetLimit;
    const size = this.body.scale, wx = clamp(target.x, -3.62, 3.62), wy = clamp(target.y, 0.16, 2.45), tx = wx / size, ty = wy / size;
    const rel = tx - this.baseX, dir = Math.sign(rel) as -1 | 0 | 1;
    const spread = starSave(rel, ty), grounded = spread || Math.abs(rel) < 0.62;
    // The last centimetres of a corner belong to one hand.
    const far = !grounded && Math.abs(rel) + 0.45 * smooth(1.2, 2.2, ty) > 2.62;
    const span = SPAN * this.body.reach + (far ? 0.07 : 0);
    const hy = lerp(0.36, 1.24, smooth(0.25, 2.15, ty));
    const across = Math.sqrt(Math.max(0.05, span * span - (ty - hy) ** 2));
    const loadX = this.baseX + dir * 0.24;
    const start = this.t;
    const hx = grounded ? this.baseX + rel * 0.45 : this.baseX + dir * Math.max(Math.abs(rel) * 0.36, Math.abs(rel) - across);
    const from = new Vector3(grounded ? this.baseX : loadX, LAUNCH_H, KEEPER_Z);
    const dx = hx - from.x;
    const T = spread ? SPREAD_T : grounded ? upTime(ty) : clamp(Math.max(0.2 + Math.abs(dx) * 0.115, Math.abs(dx) / (4.7 * this.body.spring)) / this.body.quick, 0.2, 0.62);
    const base = grounded ? Math.min(opt.load, 0.14) : opt.load;
    const load = opt.arrive === undefined || opt.maxLoad === undefined ? base : clamp(opt.arrive - T * 1.06 - start, base, Math.max(base, opt.maxLoad));
    const launch = start + load;
    const pace = opt.arrive === undefined || grounded ? T : clamp(opt.arrive - launch, T, Math.min(0.62, T * 1.45));
    this.dive = {
      target: { x: wx, y: wy }, goal: { x: tx, y: ty }, kind: spread ? 'spread' : grounded ? 'block' : far ? 'stretch' : 'dive', load, tell: opt.tell, start, launch, reach: 0, land: 0, dir: grounded ? 0 : dir, grounded, from,
      vel: new Vector3(), hips: { x: hx, y: hy }, quickest: T, timed: false, tilt: Math.atan2(tx - hx, ty - hy) * 0.94,
    };
    this.jump(this.dive, pace);
    this.feintNow = null;
  }

  /**
   * A ball that comes straight at a keeper who is still on his feet: he gets his body and both hands behind it by himself.
   * `at`: where it passes the hands, world metres; `arrive`: when. False when it is out of his way, or he has already thrown himself to a side.
   */
  meet(at: Vec2, arrive: number): boolean {
    const was = this.dive, size = this.body.scale; if (was && !was.grounded) return false;
    if (Math.abs(at.x - this.baseX * size) > FRONT) return false;
    const { b, t } = this, up = !!was && t >= was.launch, x = at.x / size, y = Math.max(0.12, at.y) / size, from = up ? b.hipsPos.clone() : new Vector3(this.baseX, LAUNCH_H, KEEPER_Z), rel = x - from.x, star = starSave(rel, y);
    const time = Math.max(0.1, arrive - READY - t), T = up ? time : Math.min(star ? SPREAD_T : upTime(y), time - CROUCH), load = up ? 0 : time - T, launch = t + load;
    this.dive = { target: { ...at }, goal: { x, y }, kind: star ? 'spread' : 'block', load, tell: was?.tell ?? 1, start: t, launch, reach: 0, land: 0, dir: 0, grounded: true, from, vel: new Vector3(), hips: { x: from.x + rel * 0.6, y: SET_H }, quickest: T, timed: true, tilt: 0, square: true };
    this.jump(this.dive, T);
    // The path of the ball is known, so the hands need no correction; whoever is already moving goes on from where he is.
    this.magnetLimit = 0; this.magnet.set(0, 0, 0); this.captured = false; this.feintNow = null;
    return true;
  }

  /** Ballistic flight of the hips that is at the save point after `pace` seconds. */
  private jump(d: Dive, pace: number): void {
    const vy = (d.hips.y - d.from.y + 0.5 * this.g * pace * pace) / pace;
    const fall = (vy + Math.sqrt(vy * vy + 2 * this.g * Math.max(0, d.from.y - LYING_H))) / this.g;
    d.vel.set((d.hips.x - d.from.x) / pace, vy, 0.12); d.reach = d.launch + pace; d.land = d.launch + Math.max(fall, pace * 0.7);
  }
  /** At push-off a ball already in the air tells how hard to jump: a slow one is met later, not fallen past. */
  private timeJump(ball: { pos: Vec3; vel: Vec3 } | null): void {
    const d = this.dive;
    if (!d || d.timed || d.grounded || this.t < d.launch) return;
    d.timed = true;
    if (!this.body.readsBend || !ball || ball.vel.z > -4) return;
    const arrive = this.t + (ball.pos.z - KEEPER_Z - 0.15) / -ball.vel.z / 0.97;
    this.jump(d, clamp(arrive - d.launch, d.quickest, Math.min(0.66, d.quickest * 1.6)));
  }

  setMood(m: KeeperMood): void { if (this.mood === 'none') { this.mood = m; this.moodT = 0; } }

  /** ball: position and velocity once it is in flight, used only for the limited hand correction. */
  step(dt: number, t: number, ball: { pos: Vec3; vel: Vec3; spin?: Vec3 } | null): void {
    this.t = t; this.clock += dt;
    if (this.mood !== 'none') this.moodT += dt;
    this.timeJump(ball);
    this.updateMagnet(dt, ball);
    this.solve(dt);
  }

  private updateMagnet(dt: number, ball: { pos: Vec3; vel: Vec3; spin?: Vec3 } | null): void {
    const d = this.dive;
    if (!d || !ball || this.magnetLimit <= 0 || ball.vel.z > -4 || ball.pos.z < KEEPER_Z - 0.2) return;
    const tt = (ball.pos.z - KEEPER_Z - 0.15) / -ball.vel.z;
    const size = this.body.scale;
    const bend = 0.5 * this.body.readsBend * MAGNUS * ((ball.spin?.y ?? 0) * ball.vel.z) * tt * tt;
    const ex = (ball.pos.x + ball.vel.x * tt + bend) / size - d.goal.x, ey = Math.max(0.12, ball.pos.y + ball.vel.y * tt - 4.9 * tt * tt) / size - d.goal.y;
    const limit = this.magnetLimit * (1 - this.body.fooled * Math.min(1, Math.abs(ball.spin?.y ?? 0) / SWERVE));
    const len = Math.hypot(ex, ey), k = len > limit ? limit / len : 1;
    // Out of range means misjudged: the hands do not chase a ball they cannot reach.
    const near = 1 - smooth(limit * 2.2, limit * 4, len);
    const step = 3.4 * dt;
    this.magnet.x = approach(this.magnet.x, ex * k * near, step);
    this.magnet.y = approach(this.magnet.y, ey * k * near, step);
  }

  private solve(dt: number): void {
    const d = this.dive, { t } = this;
    if (!d || t < d.launch) {
      this.phase = d ? 'load' : 'set';
      this.ready(dt);
      if (this.mood !== 'none') this.applyMood();
    } else if (d.grounded) {
      this.phase = t < d.reach + 0.5 ? 'flight' : 'recover';
      if (d.kind === 'spread') this.spread(d); else this.block(d);
    } else {
      this.phase = t < d.land ? 'flight' : t < d.land + 0.9 ? 'land' : 'recover';
      this.fly(d);
    }
    this.steadyElbows(dt);
    scalePose(this.b.build(this.pose), this.body.scale, KEEPER_Z);
  }

  private readonly elbow = { L: new Vector3(0, 0, -1), R: new Vector3(0, 0, -1) };
  /** Elbows swing around the shoulder-hand line at a human speed instead of flipping when the wanted side changes. */
  private steadyElbows(dt: number): void {
    const { b } = this;
    for (const s of ['L', 'R'] as const) {
      b.shoulder(s, sh);
      const axis = v.copy(b.hand[s]).sub(sh).normalize(), want = v2.copy(b.elbowPole[s]), was = this.elbow[s];
      want.addScaledVector(axis, -want.dot(axis));
      was.addScaledVector(axis, -was.dot(axis)).normalize();
      if (want.length() < 0.12) want.copy(was);
      const angle = Math.atan2(sh.crossVectors(was, want).dot(axis), was.dot(want));
      const max = dt > 0 ? 13 * dt : Math.PI;
      was.applyAxisAngle(axis, clamp(angle, -max, max)).normalize();
      b.elbowPole[s].copy(was);
    }
  }

  /** Set stance + feints + load. */
  private ready(dt: number): void {
    const { b, cues, t, dive: d } = this;
    this.baseX = damp(this.baseX, d ? this.baseX : this.shuffle, 5, dt);
    const c = this.clock + this.seedPhase, st = this.body.stance, show = lerp(0.35, 1, this.show);
    const alive = d ? 1 - smooth(0, 0.08, t - d.start) : 1;
    const beat = st.sway > 2 ? 3.1 : 1.7, rock = alive * (st.sway > 1 ? lerp(1, st.sway, show) : st.sway);
    let lean = Math.sin(c * beat) * 0.035 * rock, shift = Math.sin(c * beat + 0.4) * 0.05 * rock;
    const hops = st.hop > 1 ? lerp(1, st.hop, show) : st.hop, wave = st.wave * show * alive;
    let hop = Math.max(0, Math.sin(c * 7.2)) * 0.022 * alive * hops, gaze = 0, armL = 0, armR = 0, tap = 0, tapDir = 0;
    const f = this.feintNow;
    if (f) {
      const s = (t - f.start) / f.dur, e = smooth(0, 0.35, s) * (1 - smooth(0.62, 1, s)) * f.strength;
      const w = f.kind === 'lean' ? [1, 1, 0.5] : f.kind === 'step' ? [0.6, 1, 0.4] : f.kind === 'arms' ? [0.45, 0.4, 1] : [0, 0, 0.6];
      lean += f.dir * 0.34 * e * w[0]!; shift += f.dir * 0.6 * e * w[1]!; gaze = f.dir * 0.6 * e;
      if (f.dir > 0) armL = e * w[2]!; else armR = e * w[2]!;
      if (f.kind === 'bounce') { hop += 0.09 * Math.max(0, Math.sin(s * Math.PI * 2)) * f.strength; armL = armR = e * 0.5; }
      if (f.kind === 'step') { tap = bump(0.05, 0.5, s) * f.strength + bump(0.5, 0.95, s) * 0.7; tapDir = f.dir; }
      if (s >= 1) this.feintNow = null;
    }
    let u = 0, drop = 0, turn = 0, stepOut = 0;
    if (d) {
      u = clamp01((t - d.start) / d.load);
      const amp = d.tell;
      const e = easeOut(u);
      drop = e * (d.grounded ? 0.5 : 1); turn = smooth(0, 0.6, u) * Math.abs(d.dir);
      stepOut = smooth(0.05, 0.75, u) * Math.abs(d.dir);
      shift = lerp(shift, d.dir * e, smooth(0, 0.25, u)) * (d.dir ? 1 : 0);
      lean = lerp(lean, d.dir * 0.3 * e * amp, smooth(0, 0.25, u)); gaze = d.dir * 0.35 * e;
      if (d.dir > 0) armL = 0.7 * e; else if (d.dir < 0) armR = 0.7 * e;
    }
    const amp = d ? clamp(d.tell, 0.75, 1.3) : 1;
    cues.weightShift = shift; cues.hipDrop = drop; cues.pushLegLoad = d && d.dir ? drop : 0; cues.shoulderLean = lean;
    cues.gazeYaw = gaze; cues.armSpread = Math.max(armL, armR); cues.stepPhase = d ? stepOut : 0; cues.footTurn = turn;

    const dir = d ? d.dir : 0;
    // Launch point is fixed (from), whatever the amplitude, so reach never depends on the tell.
    const shiftM = d ? 0.24 * dir * easeOut(u) + (1 - smooth(0, 0.25, u)) * shift * 0.2 : shift * 0.2;
    const dropM = (st.height - LAUNCH_H) * drop * (u < 1 ? lerp(amp, 1, smooth(0.7, 1, u)) : 1);
    b.hipsPos.set(this.baseX + shiftM, st.height - dropM + hop, KEEPER_Z - 0.1 + 0.1 * smooth(0, 1, u));
    q.setFromAxisAngle(AZ, -lean * 0.45); b.hipsRot.copy(q).multiply(q2.setFromAxisAngle(AX, 0.3));
    b.chestRot.setFromAxisAngle(AZ, -lean).multiply(q2.setFromAxisAngle(AY, gaze * 0.35)).multiply(q2.setFromAxisAngle(AX, 0.52 - 0.12 * u));
    b.headRot.setFromAxisAngle(AZ, -lean * 0.35).multiply(q2.setFromAxisAngle(AY, gaze)).multiply(q2.setFromAxisAngle(AX, 0.1));

    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1, near = dir === k;
      const foot = b.foot[s];
      const heel = 0.16 + (dir === -k ? 0.75 * drop : 0) + hop * 4;
      const out = 0.28 + (near ? 0.62 * turn * Math.min(amp, 1.1) : 0);
      q.setFromAxisAngle(AY, k * out);
      b.footRot[s].copy(q).multiply(q2.setFromAxisAngle(AX, heel));
      foot.set(this.baseX + k * st.width, ANKLE_H, KEEPER_Z);
      v.copy(TOE).applyQuaternion(q); v2.copy(TOE).applyQuaternion(b.footRot[s]); foot.add(v).sub(v2);
      if (near) { foot.x += k * (0.6 - st.width) * stepOut; foot.y += 0.07 * bump(0, 0.8, u); }
      if (tapDir === k) { foot.x += k * 0.15 * smooth(0, 1, tap); foot.y += 0.06 * tap; }
      foot.y += hop * 0.7;
      b.kneePole[s].set(k * (0.35 + (near ? 0.5 * turn : 0)) + st.jelly * show * alive * 0.85 * Math.sin(c * 6.3), 0, 1);
      const arm = s === 'L' ? armL : armR, other = s === 'L' ? armR : armL;
      const [af, aa, ab] = st.arms, w = Math.sin(c * 5.4 + (k === 1 ? 0 : Math.PI * 0.9)), ease = d ? smooth(0, 0.7, u) : 0;
      const fwd = lerp(af + wave * 0.75 * w, 0.42, ease), abd = lerp(aa + wave * 0.3 * Math.cos(c * 5.4), 0.52, ease), bend = lerp(ab + wave * 0.25 * w, 1.25, ease);
      this.setArm(s, lerp(fwd, 0.75, arm) - other * 0.15, lerp(abd, 1.35, arm) + other * 0.12, lerp(bend, 0.35, arm));
    }
    this.footL.copy(b.foot.L); this.footR.copy(b.foot.R);
    this.keepFeetReachable();
  }

  private setArm(s: Side, fwd: number, abd: number, bend: number): void {
    armBlend(this.b, s, fwd, abd, bend, 1);
    this.b.wrist[s] = 0.25;
  }

  private keepFeetReachable(): void {
    const { b } = this;
    for (const s of ['L', 'R'] as const) {
      v.set(s === 'L' ? 0.095 : -0.095, -0.04, 0).applyQuaternion(b.hipsRot).add(b.hipsPos);
      const f = b.foot[s];
      v2.copy(f).sub(v);
      const over = v2.length() - (LEG - 0.006);
      // The heel comes up first; that is what a stretched push leg looks like.
      if (over > 0) f.addScaledVector(v2.normalize(), -over);
    }
  }

  private readonly handFrom = { L: new Vector3(), R: new Vector3() };
  private readonly poleFrom = { L: new Vector3(), R: new Vector3() };
  /** Hand goals in the chest frame at the reach moment. */
  private readonly handHeld = { L: new Vector3(), R: new Vector3() };
  private readonly chestFrom = new Quaternion(); private readonly hipsFrom = new Quaternion(); private readonly headFrom = new Quaternion();
  private captured = false;
  /** Remembers the body at push-off so that every later pose starts exactly there. */
  private capture(): void {
    if (this.captured) return;
    this.captured = true;
    const { b } = this;
    this.chestFrom.copy(b.chestRot); this.hipsFrom.copy(b.hipsRot); this.headFrom.copy(b.headRot);
    for (const s of ['L', 'R'] as const) { this.handFrom[s].copy(b.hand[s]).sub(b.hipsPos); this.poleFrom[s].copy(b.elbowPole[s]); }
    this.footL.copy(b.foot.L); this.footR.copy(b.foot.R);
  }

  private fly(d: Dive): void {
    this.capture();
    const { b, t } = this, dir = d.dir, tau = t - d.launch, T = d.reach - d.launch;
    const landTau = d.land - d.launch, since = Math.max(0, t - d.land);
    const slide = (1 - Math.exp(-4.5 * since)) / 4.5;
    const at = Math.min(tau, landTau);
    const e = clamp01(tau / T);
    const getUp = smooth(0.95, 1.95, since);
    // Hips: ballistic, then sliding on the grass.
    const flightY = d.from.y + d.vel.y * at - 0.5 * this.g * at * at;
    b.hipsPos.set(d.from.x + d.vel.x * (at + slide * 0.55), Math.max(LYING_H, flightY), KEEPER_Z + d.vel.z * at + 0.02 * since);
    // The last push steers the whole body, not only the arms.
    const steer = smooth(0, 1, e) * 0.85;
    b.hipsPos.x += this.magnet.x * steer; if (flightY > LYING_H) b.hipsPos.y = Math.max(LYING_H, b.hipsPos.y + this.magnet.y * 0.6 * steer * (1 - smooth(T, landTau, tau)));
    // Body axis: towards the ball at the reach moment, flat on the side when landing.
    const flat = dir * 1.6;
    let tilt = lerp(dir * 0.3, d.tilt, smooth(0, 0.92, e));
    tilt = lerp(tilt, flat, smooth(T, Math.max(landTau, T + 0.08), tau));
    const grd = smooth(landTau - 0.05, landTau + 0.1, tau);
    const twist = -dir * 0.22 * bump(0, 1.6, e) + dir * 0.12 * grd; // chest opens to the pitch, then rolls over
    q.setFromAxisAngle(AZ, -tilt); q2.setFromAxisAngle(AY, twist);
    const w = smooth(0, 0.55, e);
    b.chestRot.copy(this.chestFrom).slerp(v3q.copy(q).multiply(q2), w);
    q.setFromAxisAngle(AZ, -tilt * lerp(0.72, 1, smooth(0.4, 1, e))); q2.setFromAxisAngle(AY, twist * 0.4);
    b.hipsRot.copy(this.hipsFrom).slerp(v3q.copy(q).multiply(q2), w);
    q.setFromAxisAngle(AZ, -tilt * 0.78);
    b.headRot.copy(this.headFrom).slerp(v3q.copy(q).multiply(q2.setFromAxisAngle(AX, 0.05)), w);

    this.flyHands(d, e, tau, grd);
    this.flyLegs(d, tau, grd);
    if (getUp > 0) this.standUp(getUp);
    if (this.mood !== 'none' && getUp >= 1) this.applyMood();
  }

  private flyHands(d: Dive, e: number, tau: number, grd: number): void {
    const { b } = this, T = d.reach - d.launch, landIn = d.land - d.launch;
    const w = smooth(0, 1, Math.min(1, e * 1.04));
    const low = 1 - smooth(0.5, 1.5, d.goal.y), lead = d.goal.y > 1.05; // high corner: top hand, low corner: bottom hand
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1, near = d.dir === k;
      // Both hands behind the ball: near hand below / leading, far hand on top.
      const gapX = near ? 0.05 * d.dir : -0.06 * d.dir, gapY = near ? -0.07 : 0.1;
      const goal = v.set(d.goal.x + gapX + this.magnet.x, Math.max(0.09, d.goal.y + gapY + this.magnet.y), KEEPER_Z + 0.16 + (near ? 0.02 : 0));
      // After the reach moment the hands travel with the body instead of hanging in the air.
      const keep = this.handHeld[s], idle = d.kind === 'stretch' && near === lead;
      if (d.kind === 'stretch' && !idle) { goal.x -= gapX; goal.y = Math.max(0.09, d.goal.y + this.magnet.y); }
      if (idle) { b.shoulder(s, sh); goal.copy(sh).add(v2.set(d.dir * lerp(0.27, 0.36, grd), near ? lerp(-0.11, 0.06, smooth(0.3, 0.9, tau / landIn)) : lerp(0.2, 0.3, smooth(0.2, 0.8, tau / landIn)), near ? lerp(0.27, 0.42, smooth(0.3, 1.2, tau / landIn)) : 0.2)); /* the upper arm goes over the head, not across the eyes */ goal.y = Math.max(0.1, goal.y); }
      q2.copy(b.chestRot).invert();
      if (tau <= T) keep.copy(goal).sub(b.hipsPos).applyQuaternion(q2);
      else if (!idle) {
        // The hands stay in the ball's path for a moment while the body slides on, then travel with it.
        v2.copy(keep).applyQuaternion(b.chestRot).add(b.hipsPos);
        goal.lerp(v2, smooth(0.05, lerp(0.17, 0.32, 1 - smooth(0.6, 1.4, d.goal.y)), tau - T));
      }
      const hand = b.hand[s];
      hand.copy(this.handFrom[s]).add(b.hipsPos).lerp(goal, w);
      hand.z += (near ? 0.08 : 0.26) * bump(0, 1, e); // around the chest, not through it
      hand.y = Math.max(hand.y, 0.075);
      b.shoulder(s, sh);
      // On the ground the arms fold a little to absorb the fall.
      v2.copy(sh).addScaledVector(v.set(d.dir * (idle ? 0.48 : 0.42), near ? (idle ? -0.04 : -0.1) : 0.03, 0.2), 1); v2.y = Math.max(0.08, v2.y);
      hand.lerp(v2, grd * (idle ? 0.95 : 0.75));
      // The wrist is behind the palm on the shoulder-to-ball line.
      v2.copy(hand).sub(sh); const len = v2.length();
      if (len > ARM + PALM) hand.addScaledVector(v2.normalize(), -(len - ARM - PALM));
      hand.addScaledVector(v2.copy(hand).sub(sh).normalize(), -PALM * w * (1 - grd * 0.6));
      v2.set(-d.dir * 0.25, near ? lerp(-0.5, idle ? 1.6 : 0.5, grd) : lerp(-1.1, 0.5, low), near ? -1 : lerp(-0.35, -0.9, low)).normalize();
      b.elbowPole[s].copy(this.poleFrom[s]).lerp(v2, w).normalize();
      b.wrist[s] = lerp(0.25, 0.5, w);
    }
  }

  private flyLegs(d: Dive, tau: number, grd: number): void {
    const { b } = this;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1, near = d.dir === k;
      const start = s === 'L' ? this.footL : this.footR;
      // Air shape in the pelvis frame: push leg long and trailing, near knee driven up.
      const air = near ? v.set(k * 0.08, lerp(-0.62, -0.74, smooth(0.25, 0.6, tau)), 0.2) : v.set(k * 0.16, -0.79, -0.12);
      if (grd > 0) air.lerp(v2.set(k * 0.1, near ? -0.66 : -0.6, near ? 0.12 : 0.36), grd);
      air.applyQuaternion(b.hipsRot).add(b.hipsPos);
      // Near foot leaves first; the push foot stays on the grass until the leg is fully extended.
      const leave = near ? smooth(0, 0.2, tau) : smooth(0.05, 0.27, tau);
      const foot = b.foot[s];
      foot.copy(start).lerp(air, leave);
      foot.y = Math.max(foot.y, ANKLE_H * lerp(1, 0.9, grd));
      q.setFromAxisAngle(AY, k * 0.3); q.multiply(q2.setFromAxisAngle(AX, near ? 0.3 : 0.95));
      b.footRot[s].copy(q).slerp(q2.copy(b.hipsRot).multiply(v3q.setFromAxisAngle(AX, 0.75)), leave);
      b.kneePole[s].set(k * 0.4 * (1 - leave), 0.15 * leave * (near ? 1 : 0), 1);
      const toeY = foot.y + v2.copy(TOE).applyQuaternion(b.footRot[s]).y;
      if (toeY < 0.025) foot.y += 0.025 - toeY;
    }
    this.keepFeetReachable();
  }

  /** From lying on the side, over the knees, back to standing. */
  private standUp(u: number): void {
    const { b } = this, x = b.hipsPos.x - (this.dive?.dir ?? 0) * 0.1;
    const kneel = smooth(0, 0.55, u), up = smooth(0.45, 1, u);
    q.identity().multiply(q2.setFromAxisAngle(AX, lerp(0.75, 0.05, up)));
    b.chestRot.slerp(q, kneel);
    b.hipsRot.slerp(v3q.setFromAxisAngle(AX, lerp(0.5, 0.03, up)), kneel);
    b.headRot.slerp(v3q.setFromAxisAngle(AX, 0.15), kneel);
    b.hipsPos.y = lerp(lerp(b.hipsPos.y, 0.5, kneel), 0.92, up);
    b.hipsPos.x = lerp(b.hipsPos.x, x, kneel);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      b.foot[s].lerp(v.set(x + k * 0.15, ANKLE_H, KEEPER_Z + (k === 1 ? 0.12 : -0.14) * (1 - up)), kneel);
      b.foot[s].y += 0.05 * bump(0, 0.55, u);
      b.footRot[s].slerp(v3q.setFromAxisAngle(AY, k * 0.2), kneel);
      b.kneePole[s].set(k * 0.3, 0, 1);
      armBlend(b, s, lerp(0.7, 0.1, up), lerp(0.4, 0.18, up), lerp(0.8, 0.25, up), kneel);
      b.wrist[s] = lerp(b.wrist[s], 0.1, kneel);
    }
    this.carryBall(kneel);
    this.keepFeetReachable();
  }

  /** Central ball: big block on the feet, or a jump with both hands up. */
  private block(d: Dive): void {
    this.capture();
    const { b, t } = this, T = d.reach - d.launch, tau = t - d.launch, e = smooth(0, 1, tau / T);
    const back = smooth(T + 0.55, T + 1.3, tau), high = smooth(1.55, 2.3, d.goal.y);
    // For a slow ball he waits on his feet and is at the top of the jump when it comes.
    const air = Math.max(0, tau - Math.max(0, T - 0.3)), jumpV = high * 2.7, jump = Math.max(0, jumpV * air - 0.5 * this.g * air * air);
    const low = 1 - smooth(0.4, 1.2, d.goal.y);
    const x = lerp(d.from.x, d.from.x + d.vel.x * T, e * (1 - back * 0.3));
    b.hipsPos.set(x, lerp(lerp(d.from.y, lerp(SET_H, 0.9, high) - low * 0.24, e), 0.92, back) + jump, KEEPER_Z - 0.02);
    const side = clamp(d.goal.x - x, -0.6, 0.6);
    b.hipsRot.copy(this.hipsFrom).slerp(q.setFromAxisAngle(AZ, -side * 0.25).multiply(q2.setFromAxisAngle(AX, lerp(0.12 + low * 0.5, 0.03, back))), e);
    b.chestRot.copy(this.chestFrom).slerp(q.setFromAxisAngle(AZ, -side * 0.55 * (1 - back)).multiply(q2.setFromAxisAngle(AX, lerp(0.1 + low * 0.85, 0.05, back))), e);
    b.headRot.copy(this.headFrom).slerp(q.setFromAxisAngle(AX, 0.1 + low * 0.25), e);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      b.foot[s].copy(s === 'L' ? this.footL : this.footR).lerp(v.set(x + k * lerp(0.3, 0.16, back), ANKLE_H, KEEPER_Z), e);
      b.foot[s].y += jump * 0.92;
      b.footRot[s].setFromAxisAngle(AY, k * 0.3).multiply(q2.setFromAxisAngle(AX, 0.15 + smooth(0, 0.1, jump) * 0.8));
      b.kneePole[s].set(k * 0.45, 0, 1);
      const hand = b.hand[s];
      v2.copy(this.handFrom[s]).add(b.hipsPos);
      b.shoulder(s, sh);
      v.set(d.goal.x + k * 0.1 + this.magnet.x, Math.max(0.12, d.goal.y + this.magnet.y), KEEPER_Z + 0.42);
      hand.copy(v2).lerp(v, e);
      v.copy(hand).sub(sh); const len = v.length(); if (len > ARM + PALM) hand.addScaledVector(v.normalize(), -(len - ARM - PALM));
      hand.addScaledVector(v.copy(hand).sub(sh).normalize(), -PALM * e);
      v2.set(k * 0.7, -0.6, -0.5).normalize(); b.elbowPole[s].copy(this.poleFrom[s]).lerp(v2, e).normalize();
      b.wrist[s] = 0.3;
      if (back > 0) armBlend(b, s, 0.1, 0.18, 0.25, back);
    }
    this.carryBall(smooth(T, T + 0.4, tau));
    this.keepFeetReachable();
    if (this.mood !== 'none' && back >= 1) this.applyMood();
  }

  /** Drops into a star: legs split along the line, arms wide. Covers the middle down low, feet included. */
  private spread(d: Dive): void {
    this.capture();
    const { b, t } = this, T = d.reach - d.launch, tau = t - d.launch, e = smooth(0, 1, tau / T), back = smooth(T + 0.6, T + 1.5, tau), up = 1 - back;
    const x = lerp(d.from.x, d.from.x + (d.goal.x - d.from.x) * (d.square ? 0.7 : 0.5), e), side = clamp(d.goal.x - x, -0.6, 0.6);
    b.hipsPos.set(x, lerp(lerp(d.from.y, 0.4, e), 0.92, back), KEEPER_Z - 0.02);
    b.hipsRot.copy(this.hipsFrom).slerp(q.setFromAxisAngle(AZ, -side * 0.2 * up).multiply(q2.setFromAxisAngle(AX, lerp(0.16, 0.03, back))), e);
    b.chestRot.copy(this.chestFrom).slerp(q.setFromAxisAngle(AZ, -side * 0.6 * up).multiply(q2.setFromAxisAngle(AX, lerp(0.34, 0.05, back))), e);
    b.headRot.copy(this.headFrom).slerp(q.setFromAxisAngle(AX, lerp(0.3, 0.1, back)), e);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      b.foot[s].copy(s === 'L' ? this.footL : this.footR).lerp(v.set(x + k * lerp(0.84, 0.16, back), ANKLE_H, KEEPER_Z + 0.02), e);
      b.foot[s].y += 0.05 * bump(0, 1, back);
      b.footRot[s].setFromAxisAngle(AY, k * lerp(0.3, lerp(0.95, 0.2, back), e));
      b.kneePole[s].set(k * 0.25, 0.75 * up * e, 1);
      b.shoulder(s, sh);
      const hand = b.hand[s], near = !!d.square || Math.abs(side) < 0.12 || Math.sign(side) === k;
      // The nearer hand goes for the ball, the other one closes the gap on its side. Both go for a ball whose way is known.
      v.set(near ? d.goal.x + this.magnet.x + k * 0.05 : x + k * 0.72, near ? Math.max(0.14, d.goal.y + this.magnet.y) : 0.5, KEEPER_Z + 0.34);
      hand.copy(this.handFrom[s]).add(b.hipsPos).lerp(v, e);
      v.copy(hand).sub(sh); const len = v.length(); if (len > ARM + PALM) hand.addScaledVector(v.normalize(), -(len - ARM - PALM));
      hand.addScaledVector(v.copy(hand).sub(sh).normalize(), -PALM * e);
      v2.set(k * 0.8, 0.1, -0.6).normalize(); b.elbowPole[s].copy(this.poleFrom[s]).lerp(v2, e).normalize();
      b.wrist[s] = 0.3;
      if (back > 0) armBlend(b, s, 0.1, 0.18, 0.25, back);
    }
    this.carryBall(smooth(T, T + 0.4, tau));
    this.keepFeetReachable();
    if (this.mood !== 'none' && back >= 1) this.applyMood();
  }

  /** Both hands around the ball at the chest. */
  private carryBall(w: number): void {
    if (!this.holding) return;
    const { b } = this;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      v.set(k * 0.13, 0.12, 0.3).applyQuaternion(b.chestRot).add(b.hipsPos); v.y += 0.2;
      b.hand[s].lerp(v, w); b.elbowPole[s].lerp(v2.set(k * 0.6, -0.7, -0.3), w).normalize(); b.wrist[s] = lerp(b.wrist[s], 0.5, w);
    }
  }

  private applyMood(): void {
    if (this.holding) return;
    const { b, moodT: m } = this, w = smooth(0, 0.4, m);
    if (this.mood === 'celebrate') {
      const pump = 0.5 + 0.5 * Math.sin(m * 8), kind = this.celebration;
      b.chestRot.multiply(q.setFromAxisAngle(AX, (kind === 'calm' ? 0 : -0.15) * w));
      if (kind === 'fists') { armBlend(b, 'L', 2.2 + pump * 0.4, 0.4, 1.5 - pump, w); armBlend(b, 'R', 2.2 + pump * 0.4, 0.4, 1.5 - pump, w); }
      if (kind === 'roar') { b.headRot.multiply(q.setFromAxisAngle(AX, -0.3 * w)); armBlend(b, 'L', 0.35, 1.05, 0.8 + pump * 0.15, w); armBlend(b, 'R', 0.35, 1.05, 0.8 + pump * 0.15, w); }
      if (kind === 'point') { armBlend(b, 'R', 1.5, 0.12, 0.08 + pump * 0.08, w); armBlend(b, 'L', 0.2, 0.5, 1.6, w); }
      if (kind === 'calm') { armBlend(b, 'R', 1.0, 0.5, 1.8 - pump * 0.3, w); armBlend(b, 'L', 0.05, 0.18, 0.3, w); }
    } else {
      b.chestRot.multiply(q.setFromAxisAngle(AX, 0.4 * w)); b.headRot.multiply(q.setFromAxisAngle(AX, 0.55 * w));
      armBlend(b, 'L', 0.35, 0.5, 0.9, w); armBlend(b, 'R', 0.35, 0.5, 0.9, w);
    }
  }
}
const v3q = new Quaternion();
