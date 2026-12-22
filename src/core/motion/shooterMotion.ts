import { Quaternion, Vector3 } from 'three';
import { BALL_R, PLANT_T, SPOT_Z } from '../constants';
import { bump, clamp, clamp01, damp, lerp, smooth, track, type Key } from '../mathx';
import { ANKLE_H, LEG, PoseBuilder, createPose, mirrorPose, type Side } from '../pose';
import type { Foot, Pose, ShooterCues, Technique, Vec2 } from '../types';

export interface Deception {
  /** Aim x that the eyes and shoulders pretend to go for. */
  fakeX: number;
  gaze: number;      // 0..1 how much the eyes lie
  shoulders: number; // 0..1 how much the shoulders lie
}
export interface ShooterPlan {
  foot: Foot;
  /** seconds from the first step to contact */
  duration: number;
  /** run-up angle, radians off the straight line */
  angle: number;
  /** indices of steps (counted back from the plant step) that are shortened and delayed */
  stutters: readonly number[];
  bounce: number;
  /** amplitude of truthful body tells */
  tell: number;
  /** seconds before contact at which the hips start telling the truth */
  tellLead: number;
  deception: Deception;
}
export interface ShooterInput { aim: Vec2; power: number; technique: Technique }
export type ShooterMood = 'none' | 'celebrate' | 'dejected';

interface Step { side: Side; t: number; x: number; z: number; yaw: number }

const FACE = Math.PI; // the shooter faces -z
const UP = new Vector3(0, 1, 0), AX = new Vector3(1, 0, 0), AZ = new Vector3(0, 0, 1);
const TOE = new Vector3(0, -0.055, 0.14);
/** Plant ankle relative to the ball for a right-footer. */
const PLANT = { x: -0.27, z: 0.06 };

const euler = (() => {
  const a = new Quaternion();
  /** yaw (world), then pitch forward, then roll to the character's own left side. */
  return (yaw: number, pitch: number, roll: number, out: Quaternion) =>
    out.setFromAxisAngle(UP, yaw).multiply(a.setFromAxisAngle(AX, pitch)).multiply(a.setFromAxisAngle(AZ, -roll));
})();

/** Foot plan for a right-footer, built backwards from the plant step. */
function planSteps(p: ShooterPlan): Step[] {
  const dirX = Math.sin(p.angle), dirZ = -Math.cos(p.angle);
  const strides = [1.5, 1.28, 1.12, 0.98, 0.82, 0.66, 0.5, 0.42];
  const times = [0.31, 0.27, 0.27, 0.29, 0.32, 0.36, 0.4, 0.42];
  const count = clamp(Math.round((p.duration - 0.2) / 0.31), 4, 7);
  const base = times.slice(0, count).reduce((a, b) => a + b, 0);
  const scale = clamp((p.duration - 0.2 - p.stutters.length * 0.16) / base, 0.88, 1.25);
  const steps: Step[] = [{ side: 'L', t: PLANT_T, x: PLANT.x, z: SPOT_Z + PLANT.z, yaw: 0 }];
  let t = PLANT_T, cx = PLANT.x + 0.09, cz = SPOT_Z + PLANT.z;
  for (let i = 0; i < count; i++) {
    const st = p.stutters.includes(i);
    const len = strides[i]! * (st ? 0.42 : 1);
    t -= times[i]! * scale + (st ? 0.16 : 0);
    cx -= dirX * len; cz -= dirZ * len;
    const side: Side = i % 2 === 0 ? 'R' : 'L';
    const w = side === 'R' ? 0.09 : -0.09; // step width, runner's right is +x
    steps.unshift({ side, t, x: cx + w * Math.cos(p.angle), z: cz + w * Math.sin(p.angle), yaw: p.angle });
  }
  // Standing pose: the other foot next to the first one.
  const f = steps[0]!, k = f.side === 'R' ? -1 : 1;
  steps.unshift({ side: f.side === 'R' ? 'L' : 'R', t: f.t - 0.3, x: f.x + 0.24 * k * Math.cos(p.angle) - dirX * 0.12, z: f.z + 0.24 * k * Math.sin(p.angle) - dirZ * 0.12, yaw: p.angle });
  return steps;
}

const KICK_LAND = 0.42;

/**
 * Shooter body from address to celebration. The pose is a pure function of (t, smoothed cues), and the cues
 * are the only channel through which the aim reaches the body: what is visible is exactly what an observer may use.
 */
export class ShooterMotion {
  t: number;
  readonly start: number;
  readonly cues: ShooterCues;
  readonly pose: Pose = createPose();
  mood: ShooterMood = 'none';
  readonly footfalls: readonly number[];

  private readonly steps: Step[];
  private readonly b = new PoseBuilder();
  private readonly raw = createPose();
  private readonly k: 1 | -1;
  private moodT = 0;
  private lift = 0; private power = 0.7; private inside = 1; private late = 0;
  private plantYaw = 0;
  private readonly pelvis: { x: Key[]; z: Key[] };
  private idle = 0;

  constructor(readonly plan: ShooterPlan) {
    this.k = plan.foot === 'right' ? 1 : -1;
    this.steps = planSteps(plan);
    this.start = this.steps[1]!.t + 0.02;
    this.t = this.start;
    this.cues = { gazeYaw: 0, shoulderYaw: 0, hipYaw: 0, plantFootYaw: 0, approachAngle: plan.angle * this.k, trunkLean: 0, backswing: 0.7, stride: 1 };
    this.footfalls = [...this.steps.slice(2).map((s) => s.t), KICK_LAND, 0.72, 1.02];
    this.pelvis = this.planPelvis();
    this.after();
    this.solve();
  }

  /** Recovery steps after the strike. */
  private after(): void {
    this.steps.push(
      { side: 'R', t: KICK_LAND, x: 0.02, z: SPOT_Z - 0.78, yaw: 0 },
      { side: 'L', t: 0.72, x: -0.22, z: SPOT_Z - 1.3, yaw: 0 },
      { side: 'R', t: 1.02, x: 0.06, z: SPOT_Z - 1.42, yaw: 0 },
    );
  }

  private planPelvis(): { x: Key[]; z: Key[] } {
    const x: Key[] = [], z: Key[] = [];
    const s = this.steps, dx = Math.sin(this.plan.angle), dz = -Math.cos(this.plan.angle);
    const first = s[1]!, zero = s[0]!;
    const sx = (first.x + zero.x) / 2, sz = (first.z + zero.z) / 2;
    x.push([this.start - 1, sx], [this.start, sx]); z.push([this.start - 1, sz], [this.start, sz]);
    for (let i = 2; i < s.length; i++) {
      const w = s[i]!.side === 'R' ? 0.09 : -0.09;
      const len = Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.z - s[i - 1]!.z);
      const back = i === s.length - 1 ? 0.42 : 0.24 * Math.min(1, len / 1.1);
      x.push([s[i]!.t, s[i]!.x - w - dx * back]); z.push([s[i]!.t, s[i]!.z - dz * back]);
    }
    const bz = SPOT_Z;
    x.push([-0.08, -0.19], [0, -0.15], [0.12, -0.11], [KICK_LAND, -0.09], [0.72, -0.09], [1.05, -0.08], [1.5, -0.08]);
    z.push([-0.08, bz + 0.23], [0, bz + 0.1], [0.12, bz - 0.12], [KICK_LAND, bz - 0.62], [0.72, bz - 1.1], [1.05, bz - 1.34], [1.5, bz - 1.36]);
    return { x, z };
  }

  setMood(m: ShooterMood): void { if (this.mood === 'none') { this.mood = m; this.moodT = 0; } }

  /** Advance. While waiting for the start signal call with frozen=true: the player stands and breathes. */
  step(dt: number, input: ShooterInput, frozen = false): void {
    this.idle += dt;
    if (!frozen) this.t += dt;
    if (this.mood !== 'none') this.moodT += dt;
    this.updateCues(dt, input);
    this.solve();
  }

  private updateCues(dt: number, input: ShooterInput): void {
    const { plan, cues, t } = this, d = plan.deception;
    if (t > 0.02) return;
    const yaw = (x: number) => Math.atan2(x, SPOT_Z);
    const real = yaw(input.aim.x), fake = yaw(d.fakeX), lead = plan.tellLead;
    const truthGaze = d.gaze > 0 ? smooth(-0.14, -0.02, t) : 1;
    const truthSh = d.shoulders > 0 ? smooth(-lead * 0.8, -0.13, t) : 1;
    const gaze = lerp(lerp(real, fake, d.gaze), real, truthGaze) * smooth(-1.5, -0.9, t);
    const sh = lerp(lerp(real, fake, d.shoulders), real, truthSh) * smooth(-lead - 0.45, -Math.max(0.13, lead * 0.5), t);
    // Hips and plant foot never carry the fake: they are neutral, then true.
    const hip = real * smooth(-lead - 0.12, -Math.max(0.12, lead * 0.45), t);
    cues.gazeYaw = damp(cues.gazeYaw, gaze * 1.5, 14, dt);
    cues.shoulderYaw = damp(cues.shoulderYaw, sh * plan.tell * 1.15, 14, dt);
    cues.hipYaw = damp(cues.hipYaw, hip * plan.tell * 1.6, 26, dt);
    // The plant foot is steered in the air and frozen by the ground.
    if (t < PLANT_T) this.plantYaw = damp(this.plantYaw, real * smooth(PLANT_T - 0.24, PLANT_T - 0.03, t) * plan.tell * 1.7, 34, dt);
    cues.plantFootYaw = this.plantYaw;
    this.lift = damp(this.lift, clamp01((input.aim.y - 0.25) / 1.95) * smooth(-lead - 0.1, -lead * 0.45, t), 18, dt);
    this.power = damp(this.power, clamp01(input.power), 10, dt);
    this.inside = damp(this.inside, input.technique === 'inside' ? 1 : input.technique === 'panenka' ? 0.8 : 0, 12, dt);
    this.late = damp(this.late, input.technique === 'panenka' ? smooth(-0.1, -0.02, t) : 0, 30, dt);
    cues.trunkLean = lerp(0.2, -0.26, this.lift) * smooth(-lead - 0.05, -lead * 0.45, t) * Math.min(1.15, plan.tell);
    cues.backswing = lerp(0.75, 1.1, this.power);
    cues.stride = lerp(0.9, 1.1, this.power);
  }

  private solve(): void {
    const { b, t, cues, k } = this;
    // Everything below is authored for a right-footer and mirrored at the end.
    const hip = cues.hipYaw * k, sh = cues.shoulderYaw * k, gaze = cues.gazeYaw * k;
    const run = this.plan.angle;
    const toKick = smooth(-0.42, -0.06, t);
    const moving = smooth(this.start, this.start + 0.5, t) * (1 - smooth(0.7, 1.05, t));
    const phase = this.stridePhase(t);
    const swing = Math.cos(Math.PI * phase.p) * moving; // +1 when the left foot lands
    const kick = smooth(-0.4, -0.2, t) * (1 - smooth(0.35, 0.75, t));

    // Pelvis.
    const px = track(this.pelvis.x, t), pz = track(this.pelvis.z, t);
    const fast = moving * smooth(this.start + 0.3, -0.5, t);
    let h = lerp(0.925, 0.885, moving) + 0.03 * (0.5 + this.plan.bounce) * Math.cos(2 * Math.PI * (phase.f - 0.82)) * fast * (1 - kick);
    h = lerp(h, track([[-0.2, 0.865], [-0.05, 0.875], [0.1, 0.905], [0.3, 0.9]], t), kick);
    h += Math.sin(this.idle * 2.1) * 0.004;
    b.hipsPos.set(px, h, pz);
    const retract = track([[-0.36, 0], [-0.17, 0.42], [-0.05, 0.16], [0, 0.0], [0.12, -0.34], [0.4, -0.1], [0.7, 0]], t) * lerp(1, 0.8, this.inside);
    // yawR: positive turns the body towards the player's right (+x).
    const faceR = lerp(run, 0, toKick);
    const pelvisR = faceR + retract + hip + swing * 0.13 * (1 - kick);
    const post = 1 - smooth(0.3, 0.7, t), tl = cues.trunkLean * post;
    const lean = lerp(0.03, 0.17, fast) * (1 - kick) + kick * 0.06 + tl * 0.4;
    const side = -0.2 * kick * smooth(-0.3, -0.05, t) * (1 - smooth(0.1, 0.45, t)); // lean over the plant (left) leg
    euler(FACE - pelvisR, lean * 0.55, -side * 0.7, b.hipsRot);
    const chestR = faceR + sh - swing * 0.22 * (1 - kick) + retract * -0.35 + hip * 0.25;
    euler(FACE - chestR, lean * 1.15 + tl * 0.7, -side * 1.25, b.chestRot);
    const down = lerp(0.12, 0.34, smooth(-0.5, -0.15, t)) * (1 - smooth(0.05, 0.3, t));
    euler(FACE - (gaze + faceR * 0.15), down, 0, b.headRot);

    this.feet(pelvisR);
    this.reachable();
    this.arms(swing, kick, moving);
    if (this.mood !== 'none') this.applyMood();
    b.build(k === 1 ? this.pose : this.raw);
    if (k === -1) mirrorPose(this.raw, this.pose);
  }

  /** p increases by 1 per footfall (even = left lands); f = fraction inside the current step. */
  private stridePhase(t: number): { p: number; f: number } {
    const s = this.steps;
    let i = 0;
    while (i < s.length - 1 && s[i + 1]!.t <= t) i++;
    const cur = s[i]!, next = s[i + 1];
    const f = next ? clamp01((t - cur.t) / (next.t - cur.t)) : 0;
    return { p: (cur.side === 'L' ? 0 : 1) + f, f };
  }

  private feet(pelvisR: number): void {
    for (const side of ['L', 'R'] as const) this.oneFoot(side, pelvisR);
  }

  private oneFoot(side: Side, pelvisR: number): void {
    const { b, t, steps } = this;
    let i = -1;
    for (let j = 0; j < steps.length; j++) if (steps[j]!.side === side && (steps[j]!.t <= t || i < 0)) i = j;
    const cur = steps[i]!, next = steps[i + 2], other = steps[i + 1];
    const yawOf = (s: Step) => (s.t === PLANT_T ? this.plantYaw * this.k : s.yaw);
    const interval = other ? other.t - cur.t : 0.3;
    const speed = other ? Math.hypot(other.x - cur.x, other.z - cur.z) / interval : 0;
    const kicking = cur.t === PLANT_T;
    let off = next ? cur.t + interval * lerp(1.12, 0.66, clamp01((speed - 1.2) / 3)) : Infinity;
    if (kicking) off = 0.3;
    if (i < 2 && next) off = Math.max(off, this.start + (i === 0 ? 0 : 0.18));
    const foot = b.foot[side], rot = b.footRot[side];
    const pole = (yawR: number) => b.kneePole[side].set(Math.sin(yawR), 0, -Math.cos(yawR));

    if (side === 'R' && t > steps[steps.length - 5]!.t && t < KICK_LAND && this.kickFoot()) return;

    const roll = smooth(0.45, 1, clamp01((t - cur.t) / (off - cur.t))) * (kicking ? 0.55 : 0.85) * smooth(0, 1.6, speed + (kicking ? 2 : 0));
    this.pivot(cur, yawOf(cur), next ? roll : 0, foot, rot);
    pole(lerp(yawOf(cur), pelvisR, 0.35) + (side === 'R' ? 0.06 : -0.06));
    if (!next || t <= off) return;

    // Swing: from toe-off to the next landing.
    const s = clamp01((t - off) / (next.t - off));
    const fromX = foot.x, fromY = foot.y, fromZ = foot.z;
    const e = track([[0, 0], [0.25, 0.16], [0.7, 0.82], [1, 1]], s);
    const lift = clamp(speed * 0.085, 0.07, 0.36);
    foot.x = lerp(fromX, next.x, e);
    foot.z = lerp(fromZ, next.z, e);
    foot.y = lerp(fromY, ANKLE_H, s) + lift * track([[0, 0], [0.34, 1], [0.75, 0.3], [1, 0]], s);
    const pitch = track([[0, roll], [0.3, clamp(speed * 0.33, 0.3, 1.25)], [0.75, 0.1], [0.92, -0.16], [1, 0]], s);
    const yaw = lerp(yawOf(cur), yawOf(next), e);
    euler(FACE - yaw, pitch, 0, rot);
    pole(lerp(yaw, pelvisR, 0.5));
  }

  /** Flat foot, or heel raised with the ball of the foot staying exactly in place. */
  private pivot(s: Step, yawR: number, heel: number, foot: Vector3, rot: Quaternion): void {
    euler(FACE - yawR, 0, 0, rot);
    foot.copy(TOE).applyQuaternion(rot);
    foot.x += s.x; foot.y += ANKLE_H; foot.z += s.z;
    euler(FACE - yawR, heel, 0, rot);
    tmp.copy(TOE).applyQuaternion(rot);
    foot.sub(tmp);
  }

  /** Path of the kicking foot: hip-driven backswing, knee whip through the ball, follow-through. */
  private kickFoot(): boolean {
    const { b, t, steps } = this;
    const last = steps[steps.length - 5]!; // last stance of the right foot
    const off = last.t + (PLANT_T - last.t) * 0.66;
    if (t < off) return false;
    const inn = this.inside, pw = this.cues.backswing;
    const dir = this.cues.hipYaw * this.k * 0.75; // swing plane follows the hips
    const land = steps[steps.length - 3]!;
    this.pivot(last, last.yaw, 0.85, b.foot.R, b.footRot.R);
    const s0 = b.foot.R, x0 = s0.x, y0 = s0.y, z0 = s0.z - SPOT_Z;
    const fx = Math.sin(dir), fz = -Math.cos(dir);
    // along = distance in front of the ball along the swing plane; across = to the right of it
    const cut = 0.07 + 0.05 * inn; // ankle offset so the instep / inside meets the ball centre
    const along = track([[-0.17, -0.98 * pw], [-0.09, -0.7 * pw], [-0.035, -0.4], [0, -(BALL_R + cut)], [0.035, 0.3], [0.1, 0.88], [0.17, 1.12], [0.28, 1.02], [KICK_LAND, 0.78]], t);
    const across = track([[-0.17, 0.16], [0, 0.035], [0.1, -0.04 - 0.2 * inn], [0.17, -0.08 - 0.3 * inn], [KICK_LAND, 0.02]], t);
    const top = lerp(0.95, 0.62, inn) * lerp(0.85, 1.1, this.power);
    const up = track([[-0.17, 0.6 * pw], [-0.09, 0.44], [-0.035, 0.2], [0, lerp(0.125, 0.11, this.lift)], [0.035, 0.17], [0.1, top * 0.66], [0.17, top], [0.28, top * 0.62], [KICK_LAND, ANKLE_H]], t);
    const e = smooth(off, -0.17, t), out = smooth(0.25, KICK_LAND, t);
    const kx = fx * along + Math.cos(dir) * across, kz = fz * along + Math.sin(dir) * across;
    b.foot.R.set(lerp(lerp(x0, kx, e), land.x, out), lerp(y0, up, e) + 0.1 * bump(off, -0.17, t), SPOT_Z + lerp(lerp(z0, kz, e), land.z - SPOT_Z, out));
    const pitch = track([[off, 0.85], [-0.17, 1.5], [-0.06, 1.15], [0, lerp(0.85, 0.12, inn)], [0.1, lerp(0.35, -0.1, inn)], [0.2, -0.1], [KICK_LAND, 0]], t);
    const turnOut = inn * 1.05 * bump(-0.2, 0.2, t) + 0.25 * inn * bump(-0.1, 0.35, t);
    euler(FACE - (dir + turnOut), pitch, 0, b.footRot.R);
    const kn = dir + 0.35 * bump(-0.35, 0.02, t) + turnOut * 0.45;
    b.kneePole.R.set(Math.sin(kn), 0.25 * smooth(0, 0.15, t), -Math.cos(kn));
    return true;
  }

  /** Lowers the pelvis when a planted foot would be out of reach, so feet never slide or stretch. */
  private reachable(): void {
    const { b } = this;
    const max = LEG - 0.004;
    for (const s of ['L', 'R'] as const) {
      const kx = s === 'L' ? 0.095 : -0.095;
      tmp.set(kx, -0.04, 0).applyQuaternion(b.hipsRot);
      const dx = b.foot[s].x - (b.hipsPos.x + tmp.x), dz = b.foot[s].z - (b.hipsPos.z + tmp.z), dd = dx * dx + dz * dz;
      if (b.foot[s].y > 0.2 || dd > max * max * 0.9) continue;
      const top = b.foot[s].y + Math.sqrt(max * max - dd) - tmp.y;
      const over = b.hipsPos.y - top;
      if (over > -0.02) b.hipsPos.y -= 0.5 * (over + Math.sqrt(over * over + 0.0002)) * smooth(-0.02, 0.01, over);
    }
  }

  private arms(swing: number, kick: number, moving: number): void {
    const { t } = this;
    // [forward swing, abduction, elbow bend]
    const run = (s: 1 | -1): [number, number, number] => {
      const f = s * swing;
      return [lerp(0.05, -f * 0.75 - 0.05, moving), lerp(0.16, 0.2, moving), lerp(0.3, 1.45 - f * 0.25, moving)];
    };
    const L = run(1), R = run(-1);
    const lk = [track([[-0.4, 0.2], [-0.16, -0.65], [0, -0.1], [0.14, 0.75], [0.4, 0.4]], t), track([[-0.4, 0.4], [-0.16, 1.35], [0, 1.15], [0.14, 0.55], [0.4, 0.3]], t), track([[-0.4, 1], [-0.16, 0.45], [0.05, 0.55], [0.2, 0.9]], t)];
    const rk = [track([[-0.4, 0.3], [-0.16, 0.35], [0, -0.25], [0.16, -0.8], [0.45, -0.2]], t), track([[-0.4, 0.3], [0, 0.45], [0.16, 0.55], [0.4, 0.3]], t), track([[-0.4, 1.3], [0, 0.95], [0.2, 0.7]], t)];
    this.arm('L', lerp(L[0], lk[0]!, kick), lerp(L[1], lk[1]!, kick), lerp(L[2], lk[2]!, kick));
    this.arm('R', lerp(R[0], rk[0]!, kick), lerp(R[1], rk[1]!, kick), lerp(R[2], rk[2]!, kick));
  }

  private arm(side: Side, fwd: number, abd: number, bend: number): void {
    armFk(this.b, side, fwd, abd, bend);
  }

  private applyMood(): void {
    const { b, moodT: m } = this, w = smooth(0, 0.45, m);
    if (this.mood === 'celebrate') {
      const jump = Math.max(0, Math.sin((m - 0.5) * 5.2)) * smooth(0.45, 0.7, m) * (1 - smooth(3.2, 3.8, m));
      const crouch = Math.max(0, -Math.sin((m - 0.5) * 5.2)) * 0.07 * smooth(0.3, 0.7, m);
      for (const s of ['L', 'R'] as const) {
        b.foot[s].y += jump * 0.26;
        b.footRot[s].multiply(q.setFromAxisAngle(AX, jump * 0.7));
      }
      b.hipsPos.y += jump * 0.3 - crouch;
      b.chestRot.multiply(q.setFromAxisAngle(AX, -0.22 * w));
      b.headRot.multiply(q.setFromAxisAngle(AX, -0.5 * w));
      armBlend(b, 'L', 2.55 + jump * 0.2, 0.55, 0.5 + crouch * 5, w);
      armBlend(b, 'R', 2.4 + jump * 0.25, 0.6, 1.1 - jump * 0.8, w);
    } else {
      b.hipsPos.y -= 0.05 * w;
      b.chestRot.multiply(q.setFromAxisAngle(AX, 0.42 * w));
      b.headRot.multiply(q.setFromAxisAngle(AX, 0.62 * w));
      const head = smooth(0.35, 1, m);
      for (const s of ['L', 'R'] as const) armBlend(b, s, lerp(0.5, 2.15, head), lerp(0.3, 0.75, head), lerp(0.6, 2.35, head), w);
    }
  }
}

const q = new Quaternion(), tmp = new Vector3(), dirU = new Vector3(), fore = new Vector3(), sh = new Vector3(), was = new Vector3(), wasP = new Vector3();

/** Places a hand from joint-like angles in the chest frame. */
export function armFk(b: PoseBuilder, side: Side, fwd: number, abd: number, bend: number): void {
  const k = side === 'L' ? 1 : -1;
  dirU.set(k * Math.sin(abd), -Math.cos(abd) * Math.cos(fwd), Math.cos(abd) * Math.sin(fwd)).normalize();
  fore.set(-k * 0.35, Math.sin(clamp(fwd, 0, 1.6)) * 0.9 + 0.15, Math.max(0.12, Math.cos(fwd)));
  fore.addScaledVector(dirU, -fore.dot(dirU)).normalize();
  b.hand[side].copy(dirU).multiplyScalar(0.285).addScaledVector(dirU, 0.255 * Math.cos(bend)).addScaledVector(fore, 0.255 * Math.sin(bend));
  b.elbowPole[side].copy(fore).negate().applyQuaternion(b.chestRot);
  b.hand[side].applyQuaternion(b.chestRot);
  tmp.copy(b.hand[side]);
  b.shoulder(side, sh); // converges in one step because the girdle only depends weakly on the hand
  b.hand[side].copy(tmp).add(sh);
  b.shoulder(side, sh);
  b.hand[side].copy(tmp).add(sh);
}

export function armBlend(b: PoseBuilder, side: Side, fwd: number, abd: number, bend: number, w: number): void {
  was.copy(b.hand[side]); wasP.copy(b.elbowPole[side]);
  armFk(b, side, fwd, abd, bend);
  b.hand[side].lerpVectors(was, b.hand[side], w);
  b.elbowPole[side].lerpVectors(wasP, b.elbowPole[side], w).normalize();
}
