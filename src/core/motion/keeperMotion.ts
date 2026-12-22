import { Quaternion, Vector3 } from 'three';
import { GRAVITY, KEEPER_Z } from '../constants';
import { approach, bump, clamp, clamp01, damp, easeOut, lerp, smooth } from '../mathx';
import { ANKLE_H, ARM, LEG, PoseBuilder, createPose, type Side } from '../pose';
import type { KeeperCues, Pose, Vec2, Vec3 } from '../types';
import { armBlend } from './shooterMotion';

export interface KeeperBody { reach: number; spring: number; }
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

interface Dive {
  target: Vec2; load: number; tell: number;
  start: number; launch: number; reach: number; land: number;
  dir: -1 | 0 | 1; grounded: boolean;
  from: Vector3; vel: Vector3; tilt: number;
}
interface Feint { kind: FeintKind; dir: -1 | 1; strength: number; start: number; dur: number }

const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0), AZ = new Vector3(0, 0, 1);
const LYING_H = 0.2;
const HALF_STANCE = 0.27;
const SET_H = 0.76;
const TOE = new Vector3(0, -0.055, 0.14);
/** Hand centre (palm) beyond the wrist. */
export const PALM = 0.09;
const SPAN = 0.5 + ARM + PALM; // hips to palms with the arms overhead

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
  private readonly magnet = new Vector3();
  private readonly footL = new Vector3(); private readonly footR = new Vector3();
  private magnetLimit = 0;

  constructor(body: Partial<KeeperBody> = {}, private readonly seedPhase = 0) {
    this.body = { reach: 1, spring: 1, ...body };
    this.solve(0);
  }

  /** Small lateral repositioning on the line while waiting. */
  shuffleTo(x: number): void { if (!this.dive) this.shuffle = clamp(x, -0.45, 0.45); }

  feint(kind: FeintKind, dir: -1 | 1, strength: number): void {
    if (this.dive || this.feintNow) return;
    this.feintNow = { kind, dir, strength: clamp01(strength), start: this.t, dur: lerp(0.3, 0.44, clamp01(strength)) };
  }

  /** Starts the dive; visible on the very next step. Later calls are ignored: no take-backs. */
  commit(target: Vec2, opt: CommitOptions, magnetLimit = 0): void {
    if (this.dive) return;
    this.magnetLimit = magnetLimit;
    const tx = clamp(target.x, -3.62, 3.62), ty = clamp(target.y, 0.16, 2.45);
    const rel = tx - this.baseX, dir = Math.sign(rel) as -1 | 0 | 1;
    const grounded = Math.abs(rel) < 0.62;
    const span = SPAN * this.body.reach;
    const hy = lerp(0.36, 1.24, smooth(0.25, 2.15, ty));
    const across = Math.sqrt(Math.max(0.05, span * span - (ty - hy) ** 2));
    const loadX = this.baseX + dir * 0.24;
    const start = this.t;
    const hx = grounded ? this.baseX + rel * 0.45 : this.baseX + dir * Math.max(Math.abs(rel) * 0.36, Math.abs(rel) - across);
    const from = new Vector3(grounded ? this.baseX : loadX, SET_H - 0.15, KEEPER_Z);
    const dx = hx - from.x;
    const T = grounded ? 0.2 + 0.1 * smooth(1.2, 2.3, ty) : clamp(Math.max(0.2 + Math.abs(dx) * 0.115, Math.abs(dx) / (4.7 * this.body.spring)), 0.2, 0.62);
    const base = grounded ? Math.min(opt.load, 0.14) : opt.load;
    const load = opt.arrive === undefined || opt.maxLoad === undefined ? base : clamp(opt.arrive - T * 1.06 - start, base, Math.max(base, opt.maxLoad));
    const launch = start + load;
    const pace = opt.arrive === undefined || grounded ? T : clamp(opt.arrive - launch, T, Math.min(0.62, T * 1.45));
    const vy = (hy - from.y + 0.5 * GRAVITY * pace * pace) / pace;
    const fall = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, from.y - LYING_H))) / GRAVITY;
    this.dive = {
      target: { x: tx, y: ty }, load, tell: opt.tell, start, launch, reach: launch + pace,
      land: launch + Math.max(fall, pace * 0.7), dir: grounded ? 0 : dir, grounded, from,
      vel: new Vector3(dx / pace, vy, 0.12), tilt: Math.atan2(tx - hx, ty - hy) * 0.94,
    };
    this.feintNow = null;
  }

  setMood(m: KeeperMood): void { if (this.mood === 'none') { this.mood = m; this.moodT = 0; } }

  /** ball: position and velocity once it is in flight, used only for the limited hand correction. */
  step(dt: number, t: number, ball: { pos: Vec3; vel: Vec3 } | null): void {
    this.t = t; this.clock += dt;
    if (this.mood !== 'none') this.moodT += dt;
    this.updateMagnet(dt, ball);
    this.solve(dt);
  }

  private updateMagnet(dt: number, ball: { pos: Vec3; vel: Vec3 } | null): void {
    const d = this.dive;
    if (!d || !ball || this.magnetLimit <= 0 || ball.vel.z > -4 || ball.pos.z < KEEPER_Z - 0.2) return;
    const tt = (ball.pos.z - KEEPER_Z - 0.15) / -ball.vel.z;
    const ex = ball.pos.x + ball.vel.x * tt - d.target.x, ey = Math.max(0.12, ball.pos.y + ball.vel.y * tt - 4.9 * tt * tt) - d.target.y;
    const len = Math.hypot(ex, ey), k = len > this.magnetLimit ? this.magnetLimit / len : 1;
    // Out of range means misjudged: the hands do not chase a ball they cannot reach.
    const near = 1 - smooth(this.magnetLimit * 2.2, this.magnetLimit * 4, len);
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
      this.block(d);
    } else {
      this.phase = t < d.land ? 'flight' : t < d.land + 0.9 ? 'land' : 'recover';
      this.fly(d);
    }
    this.steadyElbows(dt);
    this.b.build(this.pose);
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
    const c = this.clock + this.seedPhase;
    const alive = d ? 1 - smooth(0, 0.08, t - d.start) : 1;
    let lean = Math.sin(c * 1.7) * 0.035 * alive, shift = Math.sin(c * 1.7 + 0.4) * 0.05 * alive;
    let hop = Math.max(0, Math.sin(c * 7.2)) * 0.022 * alive, gaze = 0, armL = 0, armR = 0, tap = 0, tapDir = 0;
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
    const dropM = 0.15 * drop * (u < 1 ? lerp(amp, 1, smooth(0.7, 1, u)) : 1);
    b.hipsPos.set(this.baseX + shiftM, SET_H - dropM + hop, KEEPER_Z - 0.1 + 0.1 * smooth(0, 1, u));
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
      foot.set(this.baseX + k * HALF_STANCE, ANKLE_H, KEEPER_Z);
      v.copy(TOE).applyQuaternion(q); v2.copy(TOE).applyQuaternion(b.footRot[s]); foot.add(v).sub(v2);
      if (near) { foot.x += k * 0.33 * stepOut; foot.y += 0.07 * bump(0, 0.8, u); }
      if (tapDir === k) { foot.x += k * 0.15 * smooth(0, 1, tap); foot.y += 0.06 * tap; }
      foot.y += hop * 0.7;
      b.kneePole[s].set(k * (0.35 + (near ? 0.5 * turn : 0)), 0, 1);
      const arm = s === 'L' ? armL : armR, other = s === 'L' ? armR : armL;
      this.setArm(s, lerp(0.42, 0.75, arm) - other * 0.15, lerp(0.52, 1.35, arm) + other * 0.12, lerp(1.25, 0.35, arm));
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
    const flightY = d.from.y + d.vel.y * at - 0.5 * GRAVITY * at * at;
    b.hipsPos.set(d.from.x + d.vel.x * (at + slide * 0.55), Math.max(LYING_H, flightY), KEEPER_Z + d.vel.z * at + 0.02 * since);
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
    const { b } = this, T = d.reach - d.launch;
    const w = smooth(0, 1, Math.min(1, e * 1.04));
    const low = 1 - smooth(0.5, 1.5, d.target.y);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1, near = d.dir === k;
      // Both hands behind the ball: near hand below / leading, far hand on top.
      const gapX = near ? 0.05 * d.dir : -0.06 * d.dir, gapY = near ? -0.07 : 0.1;
      const goal = v.set(d.target.x + gapX + this.magnet.x, Math.max(0.09, d.target.y + gapY + this.magnet.y), KEEPER_Z + 0.16 + (near ? 0.02 : 0));
      // After the reach moment the hands travel with the body instead of hanging in the air.
      const keep = this.handHeld[s];
      q2.copy(b.chestRot).invert();
      if (tau <= T) keep.copy(goal).sub(b.hipsPos).applyQuaternion(q2);
      else {
        // The hands stay in the ball's path for a moment while the body slides on, then travel with it.
        v2.copy(keep).applyQuaternion(b.chestRot).add(b.hipsPos);
        goal.lerp(v2, smooth(0.05, lerp(0.17, 0.32, 1 - smooth(0.6, 1.4, d.target.y)), tau - T));
      }
      const hand = b.hand[s];
      hand.copy(this.handFrom[s]).add(b.hipsPos).lerp(goal, w);
      hand.z += (near ? 0.08 : 0.26) * bump(0, 1, e); // around the chest, not through it
      hand.y = Math.max(hand.y, 0.075);
      b.shoulder(s, sh);
      // On the ground the arms fold a little to absorb the fall.
      v2.copy(sh).addScaledVector(v.set(d.dir * 0.42, near ? -0.1 : 0.03, 0.2), 1); v2.y = Math.max(0.08, v2.y);
      hand.lerp(v2, grd * 0.75);
      // The wrist is behind the palm on the shoulder-to-ball line.
      v2.copy(hand).sub(sh); const len = v2.length();
      if (len > ARM + PALM) hand.addScaledVector(v2.normalize(), -(len - ARM - PALM));
      hand.addScaledVector(v2.copy(hand).sub(sh).normalize(), -PALM * w * (1 - grd * 0.6));
      v2.set(-d.dir * 0.25, near ? lerp(-0.5, 0.5, grd) : lerp(-1.1, 0.5, low), near ? -1 : lerp(-0.35, -0.9, low)).normalize();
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
    const back = smooth(T + 0.55, T + 1.3, tau), high = smooth(1.55, 2.3, d.target.y);
    const jumpV = high * 2.7, jump = Math.max(0, jumpV * tau - 0.5 * GRAVITY * tau * tau);
    const low = 1 - smooth(0.4, 1.2, d.target.y);
    const x = lerp(d.from.x, d.from.x + d.vel.x * T, e * (1 - back * 0.3));
    b.hipsPos.set(x, lerp(lerp(d.from.y, lerp(SET_H, 0.9, high) - low * 0.24, e), 0.92, back) + jump, KEEPER_Z - 0.02);
    const side = clamp(d.target.x - x, -0.6, 0.6);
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
      v.set(d.target.x + k * 0.1 + this.magnet.x, Math.max(0.12, d.target.y + this.magnet.y), KEEPER_Z + 0.42);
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
      const pump = 0.5 + 0.5 * Math.sin(m * 8);
      b.chestRot.multiply(q.setFromAxisAngle(AX, -0.15 * w));
      armBlend(b, 'L', 2.2 + pump * 0.4, 0.4, 1.5 - pump, w); armBlend(b, 'R', 2.2 + pump * 0.4, 0.4, 1.5 - pump, w);
    } else {
      b.chestRot.multiply(q.setFromAxisAngle(AX, 0.4 * w)); b.headRot.multiply(q.setFromAxisAngle(AX, 0.55 * w));
      armBlend(b, 'L', 0.35, 0.5, 0.9, w); armBlend(b, 'R', 0.35, 0.5, 0.9, w);
    }
  }
}
const v3q = new Quaternion();
