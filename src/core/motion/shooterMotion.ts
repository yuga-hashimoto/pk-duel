import { Quaternion, Vector3 } from 'three';
import { BALL_R, PLANT_T, SPOT_Z } from '../constants';
import { bump, clamp, clamp01, damp, lerp, smooth, track, type Key } from '../mathx';
import { ANKLE_H, LEG, PoseBuilder, createPose, mirrorPose, type Side } from '../pose';
import { scalePose } from '../pose';
import type { Foot, Pose, ShooterCues, Technique, Vec2 } from '../types';
import { FORMS, type Actor, type FormId, type KickForm, type Steps } from './forms';
import {DivingPenaltyMotion} from './divingPenaltyMotion';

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
  /** a floating jump off the last but one stride, watching the keeper */
  hop?: boolean;
  /** seconds lost on each stuttered step */
  holdBack?: number;
  /** body height relative to 1.83 m */
  scale?: number;
  /** amplitude of truthful body tells */
  tell: number;
  /** seconds before contact at which the hips start telling the truth */
  tellLead: number;
  deception: Deception;
  /** how arms, trunk and feet put on a show; the run-up itself is in the fields above */
  form?: FormId;
  /** 0.75..1.15 how big this card makes its movements */
  flair?: number;
}
export interface ShooterInput { aim: Vec2; power: number; technique: Technique }
export type ShooterMood = 'none' | 'celebrate' | 'dejected';
export type Celebration = 'jump' | 'wings' | 'pump' | 'calm' | 'bow' | 'robot' | 'sword' | 'dance';

interface Step { side: Side; t: number; x: number; z: number; yaw: number }

/** Shape of the swing. Damped between kinds, so a late change of mind never pops. */
interface Swing {
  /** foot turned out (+1 inside of the boot) or in (-1 outside of the boot) */
  open: number;
  /** height the foot reaches after the ball */
  follow: number;
  /** follow-through across the body (negative) or away from it (positive) */
  wrap: number;
  /** how far through the ball the foot travels */
  through: number;
  back: number;
  /** trunk lean away from the ball, over the plant leg */
  side: number;
  /** trunk pitch added at contact: positive = over the ball */
  over: number;
}
const SWINGS: Readonly<Record<Technique, Swing>> = {
  inside: { open: 1, follow: 0.6, wrap: -0.3, through: 1, back: 0.94, side: 0.2, over: 0.02 },
  instep: { open: 0, follow: 1.02, wrap: -0.12, through: 1.08, back: 1.12, side: 0.24, over: 0.05 },
  curl: { open: 0.8, follow: 0.86, wrap: -0.62, through: 0.94, back: 1.02, side: 0.36, over: -0.03 },
  outside: { open: -0.62, follow: 0.7, wrap: 0.34, through: 0.94, back: 0.95, side: 0.08, over: 0.06 },
  knuckle: { open: 0.18, follow: 0.42, wrap: 0, through: 0.62, back: 1.04, side: 0.14, over: 0.07 },
  low: { open: 0.3, follow: 0.4, wrap: -0.16, through: 1.04, back: 1.02, side: 0.14, over: 0.2 },
  panenka: { open: 0.55, follow: 0.34, wrap: 0, through: 0.42, back: 0.9, side: 0.1, over: -0.06 },
};

const FACE = Math.PI; // the shooter faces -z
const UP = new Vector3(0, 1, 0), AX = new Vector3(1, 0, 0), AZ = new Vector3(0, 0, 1);
const TOE = new Vector3(0, -0.055, 0.14);
// Frontmost slice of the right boot in render/body.ts, relative to the ankle.
// Left-foot poses mirror this point along with the boot.
const TOE_TIP = new Vector3(0.004,-0.053,0.205);
// Rear of the actual generated boot, relative to its ankle (see render/body.ts).
const HEEL = new Vector3(0,-0.025,-0.077);
/** Plant ankle relative to the ball for a right-footer. */
const PLANT = { x: -0.27, z: 0.06 };

const euler = (() => {
  const a = new Quaternion();
  /** yaw (world), then pitch forward, then roll to the character's own left side. */
  return (yaw: number, pitch: number, roll: number, out: Quaternion) =>
    out.setFromAxisAngle(UP, yaw).multiply(a.setFromAxisAngle(AX, pitch)).multiply(a.setFromAxisAngle(AZ, -roll));
})();

const HOP_TIME = 0.2, HOP_H = 0.17;
/** Foot plan for a right-footer, built backwards from the plant step. */
function planSteps(p: ShooterPlan, style: Steps = {}, plant = PLANT, backwards = false): Step[] {
  const tempo = style.tempo ?? 1, stride = style.len ?? 1, wide = style.stance ?? 0;
  const dirX = Math.sin(p.angle), dirZ = -Math.cos(p.angle), sign=backwards?-1:1;
  const heading=backwards?-Math.PI+p.angle*1.8:p.angle;
  const strides = [1.5, 1.28, 1.12, 0.98, 0.82, 0.66, 0.5, 0.42];
  const times = [0.31, 0.27, 0.27, 0.29, 0.32, 0.36, 0.4, 0.42];
  const hold = p.holdBack ?? 0.16;
  // Time spent standing or in the air is no time for steps: too many of them would each have to be hurried.
  const running = p.duration - 0.2 - p.stutters.length * hold - (p.hop ? HOP_TIME : 0);
  const sum = (n: number) => times.slice(0, n).reduce((a, b) => a + b, 0), usual = clamp(Math.round(running / 0.31), 3, 7);
  // A form may take quicker or slower strides, but is exactly as long on the way as anybody else: the kick keeps the same clock.
  // The held stride and the hop are cues that a keeper reads, so the steps around them keep their usual times too.
  const own = p.stutters.length || p.hop ? 3 : 0, usualScale = clamp(running / sum(usual), 0.88, 1.25), rest = sum(usual) * usualScale - sum(own) * usualScale;
  const count = tempo === 1 ? usual : clamp(own + Math.round((own ? rest : running) / (0.31 * tempo)), Math.max(3, own + 1), tempo < 1 ? 8 : 7);
  const scale = tempo === 1 ? usualScale : rest / (sum(count) - sum(own));
  const steps: Step[] = [{ side: 'L', t: PLANT_T, x: plant.x, z: SPOT_Z + plant.z, yaw: backwards?-Math.PI:0 }];
  let t = PLANT_T, cx = plant.x + 0.09*sign, cz = SPOT_Z + plant.z;
  for (let i = 0; i < count; i++) {
    const st = p.stutters.includes(i);
    const len = strides[i]! * stride * (st ? 0.42 : 1);
    t -= times[i]! * (i < own ? usualScale : scale) + (st ? hold : 0) + (p.hop && i === 1 ? HOP_TIME : 0);
    cx -= dirX * len; cz -= dirZ * len;
    const side: Side = i % 2 === 0 ? 'R' : 'L';
    const w = (side === 'R' ? 0.09 : -0.09)*sign; // mirrored stance when running backwards
    const stray = i > 0 && i < count - 1 ? (style.weave ?? 0) * (i % 2 ? 1 : -1) : 0; // the plant step and the first one stay on the line
    steps.unshift({ side, t, x: cx + (w + stray) * Math.cos(p.angle), z: cz + (w + stray) * Math.sin(p.angle), yaw: backwards&&i===0 ? -Math.PI+p.angle*.65 : heading });
  }
  // Standing pose: the other foot next to the first one.
  const f = steps[0]!, k = (f.side === 'R' ? -1 : 1)*sign;
  steps.unshift({ side: f.side === 'R' ? 'L' : 'R', t: f.t - 0.3, x: f.x + (0.24 + wide) * k * Math.cos(p.angle) - dirX * 0.12, z: f.z + (0.24 + wide) * k * Math.sin(p.angle) - dirZ * 0.12, yaw: heading });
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
  private lift = 0; private power = 0.7;
  private readonly sw: Swing;
  private hopFrom = 9; private hopTo = 9;
  private holdFrom = 9; private holdTo = 9;
  private plantYaw = 0;
  private readonly pelvis: { x: Key[]; z: Key[] };
  private idle = 0;
  private readonly form: KickForm;
  private readonly penaltyHeader:DivingPenaltyMotion|null;
  private readonly show: Show;

  constructor(readonly plan: ShooterPlan, technique: Technique = 'inside', readonly celebration: Celebration = 'jump') {
    this.k = plan.foot === 'right' ? 1 : -1;
    this.sw = { ...SWINGS[technique] };
    this.form = FORMS[plan.form ?? 'classic'];
    this.penaltyHeader=this.form.headStrike?new DivingPenaltyMotion():null;
    this.show = new Show(plan.flair ?? 1);
    this.steps = planSteps(plan, this.form.steps, this.form.backHeel ? {x:0.26,z:0.36} : this.form.crossBehind ? {x:0.29,z:-0.035} : PLANT, this.form.backHeel);
    const at = (back: number) => this.steps[this.steps.length - 1 - back]?.t ?? 9;
    if (plan.hop) { this.hopFrom = at(2) + 0.13; this.hopTo = at(1); }
    const held = plan.stutters[0];
    if (held !== undefined) { this.holdFrom = at(held + 1); this.holdTo = at(held); }
    this.start = Math.round((this.steps[1]!.t + 0.02) * 1e9) / 1e9; // the same clock to the last bit, however the strides were added up
    this.t = this.start;
    this.cues = { gazeYaw: 0, shoulderYaw: 0, hipYaw: 0, plantFootYaw: 0, approachAngle: plan.angle * this.k, trunkLean: 0, backswing: 0.7, stride: 1, pause: 0 };
    this.footfalls = [...this.steps.slice(2).map((s) => s.t), KICK_LAND, 0.72, 1.02];
    this.pelvis = this.planPelvis();
    this.after();
    this.solve();
  }

  /** Recovery steps after the strike. */
  private after(): void {
    if(this.form.backHeel){
      this.steps.push(
        {side:'R',t:KICK_LAND,x:-0.13,z:SPOT_Z+0.56,yaw:-Math.PI},
        {side:'L',t:0.72,x:0.18,z:SPOT_Z+0.84,yaw:-Math.PI},
        {side:'R',t:1.02,x:-0.13,z:SPOT_Z+0.98,yaw:-Math.PI},
      );return;
    }
    const x = this.form.crossBehind ? 0.34 : 0;
    this.steps.push(
      { side: 'R', t: KICK_LAND, x: x+0.02, z: SPOT_Z - 0.78, yaw: 0 },
      { side: 'L', t: 0.72, x: x-0.22, z: SPOT_Z - 1.3, yaw: 0 },
      { side: 'R', t: 1.02, x: x+0.06, z: SPOT_Z - 1.42, yaw: 0 },
    );
  }

  private planPelvis(): { x: Key[]; z: Key[] } {
    const x: Key[] = [], z: Key[] = [];
    const s = this.steps, dx = Math.sin(this.plan.angle), dz = -Math.cos(this.plan.angle);
    const first = s[1]!, zero = s[0]!;
    const sx = (first.x + zero.x) / 2, sz = (first.z + zero.z) / 2;
    x.push([this.start - 1, sx], [this.start, sx]); z.push([this.start - 1, sz], [this.start, sz]);
    for (let i = 2; i < s.length; i++) {
      const w = (s[i]!.side === 'R' ? 0.09 : -0.09)*(this.form.backHeel?-1:1);
      const len = Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.z - s[i - 1]!.z);
      const back = i === s.length - 1 ? 0.42 : 0.24 * Math.min(1, len / 1.1);
      if (this.form.steps?.freeze && s[i]!.t === this.holdTo) { x.push([this.holdTo - STEP_AFTER_FREEZE, x[x.length - 1]![1]]); z.push([this.holdTo - STEP_AFTER_FREEZE, z[z.length - 1]![1]]); }
      x.push([s[i]!.t, s[i]!.x - w - dx * back]); z.push([s[i]!.t, s[i]!.z - dz * back]);
    }
    const bz = SPOT_Z;
    if(this.form.backHeel){
      x.push([-0.08,0.12],[0,0.12],[0.12,0.10],[KICK_LAND,0.025],[0.72,0.025],[1.05,0.025],[1.5,0.025]);
      z.push([-0.08,bz+0.58],[0,bz+0.43],[0.12,bz+0.41],[KICK_LAND,bz+0.57],[0.72,bz+0.66],[1.05,bz+0.91],[1.5,bz+0.93]);
      return {x,z};
    }
    if (this.form.crossBehind) x.push([-0.08,0.34], [0,0.29], [0.12,0.29], [KICK_LAND,0.25], [0.72,0.25], [1.05,0.26], [1.5,0.26]);
    else x.push([-0.08, -0.19], [0, -0.15], [0.12, -0.11], [KICK_LAND, -0.09], [0.72, -0.09], [1.05, -0.08], [1.5, -0.08]);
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
    const want = SWINGS[input.technique], sw = this.sw;
    for (const k of Object.keys(sw) as (keyof Swing)[]) sw[k] = damp(sw[k], want[k], 12, dt);
    cues.pause = Math.max(this.hopY(t) / HOP_H, this.holdAmount(t));
    cues.trunkLean = lerp(0.2, -0.26, this.lift) * smooth(-lead - 0.05, -lead * 0.45, t) * Math.min(1.15, plan.tell);
    cues.backswing = lerp(0.75, 1.1, this.power) * sw.back;
    cues.stride = lerp(0.9, 1.1, this.power);
  }

  /** Height of the hop above the running stride. */
  private hopY(t: number): number {
    const s = (t - this.hopFrom) / (this.hopTo - this.hopFrom);
    return s > 0 && s < 1 ? HOP_H * 4 * s * (1 - s) : 0;
  }

  private solve(): void {
    const { b, t, cues, k } = this;
    // Everything below is authored for a right-footer and mirrored at the end.
    const hip = cues.hipYaw * k, sh = cues.shoulderYaw * k, gaze = cues.gazeYaw * k;
    const run = this.plan.angle;
    const toKick = smooth(-0.42, -0.06, t);
    const moving = smooth(this.start, this.start + 0.5, t) * (1 - smooth(0.7, 1.05, t));
    const phase = this.stridePhase(t);
    const held = this.holdAmount(t), still = this.form.steps?.freeze ? held : 0;
    const swing = Math.cos(Math.PI * phase.p) * moving * (1 - still); // +1 when the left foot lands
    const kick = smooth(-0.4, -0.2, t) * (1 - smooth(0.35, 0.75, t));

    // Pelvis.
    const px = track(this.pelvis.x, t), pz = track(this.pelvis.z, t);
    const fast = moving * smooth(this.start + 0.3, -0.5, t);
    let h = lerp(0.925, 0.885, moving) + 0.03 * (0.5 + this.plan.bounce) * Math.cos(2 * Math.PI * (phase.f - 0.82)) * fast * (1 - kick) * (1 - still);
    h = lerp(h, track([[-0.2, 0.865], [-0.05, 0.875], [0.1, 0.905], [0.3, 0.9]], t), kick);
    h += Math.sin(this.idle * 2.1) * 0.004 + this.hopY(t);
    const crossed = this.form.crossBehind ? bump(-0.42,0.37,t) : 0;
    b.hipsPos.set(px, h - 0.085 * crossed - (this.form.backHeel ? .08*bump(-.55,.42,t) : 0), pz);
    const retract = track([[-0.36, 0], [-0.17, 0.42], [-0.05, 0.16], [0, 0.0], [0.12, -0.34], [0.4, -0.1], [0.7, 0]], t) * lerp(1, 0.8, clamp01(this.sw.open));
    // yawR: positive turns the body towards the player's right (+x).
    const faceR = this.form.backHeel ? lerp(-Math.PI+run*1.8,-Math.PI,smooth(-0.83,-0.27,t)) : lerp(run, 0, toKick);
    const pelvisR = faceR + retract + hip + swing * 0.13 * (1 - kick);
    const post = 1 - smooth(0.3, 0.7, t), tl = cues.trunkLean * post;
    const lean = lerp(0.03, 0.17, fast) * (1 - kick) + kick * 0.06 + tl * 0.4 + this.sw.over * (this.form.swing?.over ?? 1) * smooth(-0.3, -0.04, t) * (1 - smooth(0.12, 0.5, t));
    const side = (this.form.crossBehind ? 1 : -1)*this.sw.side * (this.form.swing?.side ?? 1) * kick * smooth(-0.3, -0.05, t) * (1 - smooth(0.1, 0.45, t)); // lean over the plant (left) leg
    euler(FACE - pelvisR, lean * 0.55, -side * 0.7, b.hipsRot);
    const chestR = faceR + sh - swing * 0.22 * (1 - kick) + retract * -0.35 + hip * 0.25;
    euler(FACE - chestR, lean * 1.15 + tl * 0.7, -side * 1.25, b.chestRot);
    const down = lerp(0.12, 0.34, smooth(-0.5, -0.15, t)) * (1 - smooth(0.05, 0.3, t));
    euler(FACE - (gaze + faceR * (this.form.backHeel ? .6 : .15)), down, 0, b.headRot);

    const show = this.perform(swing, held);
    this.feet(pelvisR);
    show.feet(b, this.ground);
    this.reachable();
    this.arms(swing * this.show.flair, kick, moving);
    show.finish(b);
    if (this.mood !== 'none') this.applyMood();
    b.build(k === 1 ? this.pose : this.raw);
    if (k === -1) mirrorPose(this.raw, this.pose);
    scalePose(this.pose, this.plan.scale ?? 1, SPOT_Z);
    this.penaltyHeader?.apply(this.pose,t,cues,this.plan.scale??1);
  }

  private holdAmount(t: number): number { return this.plan.stutters.length ? smooth(this.holdFrom, this.holdFrom + 0.12, t) * (1 - smooth(this.holdTo - 0.12, this.holdTo, t)) : 0; }

  /** The form's own show: while standing, on the way and after the strike. Gone from arms and trunk when the leg swings. */
  private perform(beat: number, held: number): Show {
    const { form, show, t } = this;
    const standing = 1 - smooth(this.start, this.start + 0.35, t), running = (1 - standing) * (1 - smooth(-0.42, -0.2, t)), after = smooth(0.15, 0.45, t);
    show.open(this.b, t, this.idle, beat, held, this.hopY(t) / HOP_H);
    show.act(form.ritual, standing * (1 - smooth(-0.42, -0.2, t)));
    show.act(form.carry, running);
    if (t > 0.15) show.act(form.finish, after);
    return show;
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

  /** 1 = the foot stands on the grass, 0 = free in the air; soft at take-off and landing */
  private readonly ground = { L: 1, R: 1 };
  private feet(pelvisR: number): void {
    for (const side of ['L', 'R'] as const) this.oneFoot(side, pelvisR);
  }

  private oneFoot(side: Side, pelvisR: number): void {
    const { b, t, steps } = this;
    let i = -1;
    for (let j = 0; j < steps.length; j++) if (steps[j]!.side === side && (steps[j]!.t <= t || i < 0)) i = j;
    const cur = steps[i]!, next = steps[i + 2], other = steps[i + 1];
    const yawOf = (s: Step) => (s.t === PLANT_T ? (this.form.backHeel ? -Math.PI : 0)+this.plantYaw * this.k : s.yaw);
    const interval = other ? other.t - cur.t : 0.3;
    const speed = other ? Math.hypot(other.x - cur.x, other.z - cur.z) / interval : 0;
    const kicking = cur.t === PLANT_T;
    let off = next ? cur.t + interval * lerp(1.12, 0.66, clamp01((speed - 1.2) / 3)) : Infinity;
    if (kicking) off = 0.3;
    if (cur.t < this.hopFrom && other && other.t === this.hopTo) off = this.hopFrom;
    if (i < 2 && next) off = Math.max(off, this.start + (i === 0 ? 0 : 0.18));
    if (this.form.steps?.freeze && other?.t === this.holdTo) off = Math.max(off, this.holdTo - STEP_AFTER_FREEZE); // stays down until the hold is over
    const foot = b.foot[side], rot = b.footRot[side];
    const pole = (yawR: number) => b.kneePole[side].set(Math.sin(yawR), 0, -Math.cos(yawR));

    this.ground[side] = 1;
    if (side === 'R' && t > steps[steps.length - 5]!.t && t < KICK_LAND && (this.form.backHeel ? this.heelFoot() : this.form.toeStrike ? this.toeFoot() : this.kickFoot())) { this.ground.R = smooth(KICK_LAND - 0.12, KICK_LAND, t); return; }

    const roll = smooth(0.45, 1, clamp01((t - cur.t) / (off - cur.t))) * (kicking ? 0.55 : 0.85) * smooth(0, 1.6, speed + (kicking ? 2 : 0));
    this.pivot(cur, yawOf(cur), next ? roll : 0, foot, rot);
    pole(lerp(yawOf(cur), pelvisR, 0.35) + (side === 'R' ? 0.06 : -0.06));
    if (!next || t <= off) return;

    // Swing: from toe-off to the next landing.
    const s = clamp01((t - off) / (next.t - off));
    this.ground[side] = Math.max(1 - smooth(0, 0.3, s), smooth(0.72, 1, s));
    const fromX = foot.x, fromY = foot.y, fromZ = foot.z;
    const e = track([[0, 0], [0.25, 0.16], [0.7, 0.82], [1, 1]], s);
    const lift = clamp(speed * 0.085, 0.07, 0.36);
    foot.x = lerp(fromX, next.x, e);
    foot.z = lerp(fromZ, next.z, e);
    foot.y = lerp(fromY, ANKLE_H, s) + this.hopY(t) * 0.8 + lift * track([[0, 0], [0.34, 1], [0.75, 0.3], [1, 0]], s);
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

  /** A backheel: turn on the final steps, then swing the rear of the boot through the ball. */
  private heelFoot(): boolean {
    const {b,t,steps}=this, last=steps[steps.length-5]!, land=steps[steps.length-3]!;
    const off=last.t+(PLANT_T-last.t)*.66;
    if(t<off)return false;
    this.pivot(last,last.yaw,.85,b.foot.R,b.footRot.R);
    const x0=b.foot.R.x,y0=b.foot.R.y,z0=b.foot.R.z-SPOT_Z;
    // The true hip cue rotates the heel's contact plane, without changing
    // selected technique or the authoritative ball launch.
    const dir=this.cues.hipYaw*this.k*.75, scale=this.plan.scale??1;
    const turn=smooth(off,-.14,t), recover=smooth(.27,KICK_LAND,t);
    const along=track([[-.17,.52],[-.09,.4],[-.035,.25],[0,BALL_R/scale],[.035,.02],[.10,-.10],[.17,-.08],[.27,.21],[KICK_LAND,.56]],t);
    const lateral=track([[-.17,-.14],[-.035,-.045],[0,0],[.10,-.04],[.27,-.13],[KICK_LAND,land.x]],t);
    const y=track([[-.17,.32],[-.09,.27],[-.035,.18],[0,BALL_R/scale],[.035,.13],[.10,.18],[.17,.22],[.27,.18],[KICK_LAND,ANKLE_H-.025]],t);
    const yaw=lerp(FACE-last.yaw-2*Math.PI,-dir,turn);
    const pitch=track([[off,.85],[-.16,-.14],[-.06,-.12],[0,0],[.09,.15],[.2,.15],[KICK_LAND,0]],t);
    euler(lerp(yaw,0,recover),pitch,0,b.footRot.R);
    // Track the rear surface itself, then subtract its rotated offset to
    // obtain an ankle goal. The exact contact is on the incoming hemisphere.
    tmp.copy(HEEL).applyQuaternion(b.footRot.R);
    const x=-Math.sin(dir)*along+Math.cos(dir)*lateral-tmp.x;
    const z=Math.cos(dir)*along+Math.sin(dir)*lateral-tmp.z;
    b.foot.R.set(lerp(lerp(x0,x,turn),land.x,recover),lerp(lerp(y0,y-tmp.y,turn),ANKLE_H,recover),SPOT_Z+lerp(lerp(z0,z,turn),land.z-SPOT_Z,recover));
    const toeY=b.foot.R.y+tmp.copy(TOE).applyQuaternion(b.footRot.R).y;
    if(toeY<.012)b.foot.R.y+=.012-toeY;
    const poleYaw=lerp(last.yaw,-Math.PI-dir,turn);
    b.kneePole.R.set(Math.sin(poleYaw),0,-Math.cos(poleYaw));
    return true;
  }

  /** A compact futsal-style jab. Track the actual front surface rather than
   * shortening the generic swing (which still strikes with its instep). */
  private toeFoot(): boolean {
    const {b,t,steps}=this,last=steps[steps.length-5]!,land=steps[steps.length-3]!;
    const off=last.t+(PLANT_T-last.t)*.66;
    if(t<off)return false;
    this.pivot(last,last.yaw,.85,b.foot.R,b.footRot.R);
    const x0=b.foot.R.x,y0=b.foot.R.y,z0=b.foot.R.z-SPOT_Z;
    const dir=this.cues.hipYaw*this.k*.75,scale=this.plan.scale??1;
    const turn=smooth(off,-.17,t),recovery=smooth(.25,KICK_LAND,t);
    // The back of the ball is reached on the exact contact frame for every
    // body scale. The tip's direction/plane follows the true hip cue.
    const power=this.power;
    const along=track([[-.17,lerp(.38,.49,power)],[-.09,.32],[-.035,.23],[0,BALL_R/scale],[.035,-.10],[.10,-.31],[.17,-.49],[.27,-.55],[KICK_LAND,-.64]],t);
    const across=track([[-.17,.13],[-.09,.08],[-.035,.025],[0,0],[.10,.055],[.17,.075],[KICK_LAND,.03]],t);
    const y=track([[-.17,.28],[-.09,.21],[-.035,.15],[0,BALL_R/scale],[.035,.13],[.10,.20],[.17,.24],[.27,.19],[KICK_LAND,ANKLE_H-.053]],t);
    const pitch=track([[off,.85],[-.17,.35],[-.06,.10],[0,0],[.10,.06],[.2,-.03],[KICK_LAND,0]],t);
    euler(FACE-lerp(last.yaw,dir,turn)*(1-recovery),pitch,0,b.footRot.R);
    tmp.copy(TOE_TIP).applyQuaternion(b.footRot.R);
    const x=-Math.sin(dir)*along+Math.cos(dir)*across-tmp.x;
    const z=Math.cos(dir)*along+Math.sin(dir)*across-tmp.z;
    b.foot.R.set(lerp(lerp(x0,x,turn),land.x,recovery),lerp(lerp(y0,y-tmp.y,turn),ANKLE_H,recovery),SPOT_Z+lerp(lerp(z0,z,turn),land.z-SPOT_Z,recovery));
    const toeY=b.foot.R.y+tmp.copy(TOE_TIP).applyQuaternion(b.footRot.R).y;
    if(toeY<.012)b.foot.R.y+=.012-toeY;
    const poleYaw=lerp(last.yaw,dir+.16*bump(-.35,.16,t),turn);
    b.kneePole.R.set(Math.sin(poleYaw),0,-Math.cos(poleYaw));
    return true;
  }

  /** Path of the kicking foot: hip-driven backswing, knee whip through the ball, follow-through. */
  private kickFoot(): boolean {
    const { b, t, steps } = this;
    const last = steps[steps.length - 5]!; // last stance of the right foot
    const off = last.t + (PLANT_T - last.t) * 0.66;
    if (t < off) return false;
    const { sw } = this, inn = clamp01(sw.open), shape = this.form.swing ?? {}, pw = this.cues.backswing * (shape.back ?? 1);
    const through = sw.through * (shape.through ?? 1), wrap = sw.wrap * (shape.wrap ?? 1);
    const dir = this.cues.hipYaw * this.k * 0.75; // swing plane follows the hips
    const land = steps[steps.length - 3]!;
    this.pivot(last, last.yaw, 0.85, b.foot.R, b.footRot.R);
    const s0 = b.foot.R, x0 = s0.x, y0 = s0.y, z0 = s0.z - SPOT_Z;
    const fx = Math.sin(dir), fz = -Math.cos(dir);
    const tuck = this.plan.hop ? 0 : 1; // the heel comes up behind the thigh; after a hop there is no time for that
    // along = distance in front of the ball along the swing plane; across = to the right of it
    const cut = 0.07 + 0.05 * inn; // ankle offset so the instep / inside meets the ball centre
    const along = this.form.crossBehind ? track([[-0.17,-0.78*pw],[-0.09,-0.62*pw],[-0.035,-0.4],[0,-(BALL_R+cut)],[0.035,0.09],[0.1,0.18],[0.17,0.08],[0.24,-0.16],[0.3,0.08],[KICK_LAND,0.78]],t) : track([[-0.17, lerp(-0.98, -0.8, tuck) * pw], [-0.09, lerp(-0.7, -0.64, tuck) * pw], [-0.035, -0.4], [0, -(BALL_R + cut)], [0.035, 0.3], [0.1, 0.88 * lerp(1, through, 0.7)], [0.17, 1.12 * through], [0.28, 1.02 * lerp(1, through, 0.7)], [KICK_LAND, 0.78]], t);
    const across = this.form.crossBehind ? track([[-0.17,0.56],[-0.09,0.47],[-0.035,0.16],[0,0.035],[0.035,-0.12],[0.1,-0.19],[0.17,-0.15],[0.24,0.1],[0.3,0.48],[KICK_LAND,land.x]], t) : track([[-0.17, 0.16], [0, 0.035], [0.1, wrap * 0.7], [0.17, wrap], [KICK_LAND, 0.02]], t);
    const top = sw.follow * (shape.follow ?? 1) * lerp(0.85, 1.1, this.power);
    const up = this.form.crossBehind ? track([[-0.17,0.60*pw],[-0.09,0.44],[-0.035,0.2],[0,lerp(0.125,0.11,this.lift)],[0.035,0.16],[0.1,0.28],[0.17,0.32],[0.25,0.34],[0.3,0.28],[KICK_LAND,ANKLE_H]],t) : track([[-0.17, lerp(0.6, 0.64, tuck) * pw], [-0.09, lerp(0.44, 0.5, tuck)], [-0.035, 0.2], [0, lerp(0.125, 0.11, this.lift)], [0.035, 0.17], [0.1, top * 0.66], [0.17, top], [0.28, top * 0.62], [KICK_LAND, ANKLE_H]], t);
    const e = smooth(off, -0.17, t), out = smooth(0.25, KICK_LAND, t);
    const kx = fx * along + Math.cos(dir) * across, kz = fz * along + Math.sin(dir) * across;
    b.foot.R.set(lerp(lerp(x0, kx, e), land.x, out), lerp(y0, up, e) + 0.1 * bump(off, -0.17, t), SPOT_Z + lerp(lerp(z0, kz, e), land.z - SPOT_Z, out));
    const pitch = track([[off, 0.85], [-0.17, 1.5], [-0.06, 1.15], [0, lerp(0.85, 0.12, clamp01(Math.abs(sw.open)))], [0.1, lerp(0.35, -0.1, inn)], [0.2, -0.1], [KICK_LAND, 0]], t);
    const turnOut = sw.open * 1.05 * bump(-0.2, 0.2, t) + 0.25 * inn * bump(-0.1, 0.35, t);
    euler(FACE - (dir + turnOut), pitch, 0, b.footRot.R);
    const toeY = b.foot.R.y + tmp.copy(TOE).applyQuaternion(b.footRot.R).y;
    if (toeY < 0.012) b.foot.R.y += 0.012 - toeY; // the studs brush the grass, never dig in
    const kn = this.form.crossBehind ? dir + track([[-0.35,0],[-0.12,1.1],[0,1.5],[0.025,2.8],[0.17,2.4],[0.25,1.8],[0.35,0]],t) : dir + 0.35 * bump(-0.35, 0.02, t) + turnOut * 0.45;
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
      if (this.ground[s] <= 0 || dd > max * max * 0.9) continue;
      const top = b.foot[s].y + Math.sqrt(max * max - dd) - tmp.y;
      const over = b.hipsPos.y - top;
      if (over > -0.02) b.hipsPos.y -= 0.5 * (over + Math.sqrt(over * over + 0.0002)) * smooth(-0.02, 0.01, over) * this.ground[s];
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

  private leap(m: number, w: number): void {
    const { b } = this;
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
  }

  private applyMood(): void {
    const { b, moodT: m } = this, w = smooth(0, 0.45, m);
    if (this.mood === 'celebrate') {
      if (this.celebration === 'jump') this.leap(m, w);
      else if (this.celebration === 'wings') {
        const sway = Math.sin(m * 2.4) * 0.22;
        b.chestRot.multiply(q.setFromAxisAngle(AZ, sway * w)).multiply(q.setFromAxisAngle(AX, -0.16 * w)); b.headRot.multiply(q.setFromAxisAngle(AX, -0.38 * w));
        armBlend(b, 'L', 0.1, 1.5 + sway, 0.12, w); armBlend(b, 'R', 0.1, 1.5 - sway, 0.12, w);
      } else if (this.celebration === 'pump') {
        const beat = Math.max(0, Math.sin((m - 0.25) * 6.4)) * smooth(0.25, 0.5, m) * (1 - smooth(2.6, 3.2, m));
        b.hipsPos.y -= 0.09 * w * beat; b.chestRot.multiply(q.setFromAxisAngle(AX, (0.12 - 0.3 * beat) * w)); b.headRot.multiply(q.setFromAxisAngle(AX, -0.2 * w));
        armBlend(b, 'R', 1.9 - 1.15 * beat, 0.3, 1.7, w); armBlend(b, 'L', 0.2, 0.35, 1.2, w);
      } else if (this.celebration === 'bow') {
        // Stands straight, then bows deeply and slowly comes up again.
        const deep = smooth(0.45, 1.05, m) * (1 - smooth(1.9, 2.6, m));
        b.chestRot.multiply(q.setFromAxisAngle(AX, 0.95 * deep)); b.headRot.multiply(q.setFromAxisAngle(AX, 0.4 * deep));
        armBlend(b, 'L', 0.12 + 0.5 * deep, 0.12, 0.1, w); armBlend(b, 'R', 0.12 + 0.5 * deep, 0.12, 0.1, w);
      } else if (this.celebration === 'robot') {
        // Moves from pose to pose without anything in between.
        const n = m * 2.6, i = Math.floor(n), snap = smooth(0, 0.22, n - i), pose = (j: number, side: number) => ((j + side) % 2 ? [1.55, 0.25, 1.5] : [0.1, 1.45, 1.5]) as [number, number, number], turn = (j: number) => (j % 2 ? 0.35 : -0.35);
        for (const [s, o] of [['L', 0], ['R', 1]] as const) { const a = pose(Math.max(0, i - 1), o), c = pose(i, o); armBlend(b, s, lerp(a[0], c[0], snap), lerp(a[1], c[1], snap), lerp(a[2], c[2], snap), w); }
        b.headRot.multiply(q.setFromAxisAngle(AY, lerp(turn(Math.max(0, i - 1)), turn(i), snap) * w));
      } else if (this.celebration === 'sword') {
        // Hand to the hip, one cut upwards, and the arm stays where the cut ended.
        const cut = smooth(0.75, 0.95, m), ready = smooth(0.15, 0.6, m);
        b.chestRot.multiply(q.setFromAxisAngle(AY, (0.55 * ready - 0.95 * cut) * w)).multiply(q.setFromAxisAngle(AX, (0.18 * ready - 0.26 * cut) * w)); b.hipsPos.y -= 0.05 * ready * (1 - cut);
        armBlend(b, 'R', lerp(0.75, 2.05, cut), lerp(-0.45, 0.95, cut), lerp(1.35, 0.05, cut), ready); armBlend(b, 'L', 0.15, 0.25, 0.9, w);
      } else if (this.celebration === 'dance') {
        const beat = m * 7, up = 0.5 + 0.5 * Math.sin(beat);
        b.hipsPos.x += 0.05 * Math.sin(beat) * w; b.hipsPos.y -= 0.03 * Math.abs(Math.cos(beat)) * w;
        b.chestRot.multiply(q.setFromAxisAngle(AZ, 0.16 * Math.sin(beat) * w)).multiply(q.setFromAxisAngle(AY, 0.3 * Math.sin(beat / 2) * w)); b.headRot.multiply(q.setFromAxisAngle(AZ, -0.18 * Math.sin(beat) * w));
        armBlend(b, 'L', 1.1 + 1.5 * up, 0.45, 1.2 - 0.9 * up, w); armBlend(b, 'R', 2.6 - 1.5 * up, 0.45, 0.3 + 0.9 * up, w);
      } else {
        // Cool: chin up, one finger to the sky, the other arm loose.
        b.chestRot.multiply(q.setFromAxisAngle(AX, -0.08 * w)); b.headRot.multiply(q.setFromAxisAngle(AX, -0.3 * w));
        armBlend(b, 'R', 2.75, 0.18, 0.12, smooth(0.3, 0.9, m)); armBlend(b, 'L', 0.05, 0.16, 0.25, w);
      }
    } else {
      b.hipsPos.y -= 0.05 * w;
      b.chestRot.multiply(q.setFromAxisAngle(AX, 0.42 * w));
      b.headRot.multiply(q.setFromAxisAngle(AX, 0.62 * w));
      const head = smooth(0.35, 1, m);
      for (const s of ['L', 'R'] as const) armBlend(b, s, lerp(0.5, 2.15, head), lerp(0.3, 0.75, head), lerp(0.6, 2.35, head), w);
    }
  }
}

/** seconds that the one step after a dead stop takes */
const STEP_AFTER_FREEZE = 0.2;

/** Carries out what a form asks for. The trunk moves at once; feet, hands and the whole body once the usual motion has placed them. */
class Show implements Actor {
  t = 0; time = 0; beat = 0; hold = 0; air = 0;
  private w = 0;
  private b!: PoseBuilder;
  private readonly lifts = { L: [0, 0], R: [0, 0] };
  private readonly hands: [Side, number, number, number, number][] = [];
  private used = 0; private heel = 0; private up = 0; private round = 0;

  constructor(readonly flair: number) {}

  open(b: PoseBuilder, t: number, time: number, beat: number, hold: number, air: number): void {
    this.b = b; this.t = t; this.time = time; this.beat = beat; this.hold = hold; this.air = air;
    this.used = 0; this.heel = this.up = this.round = 0;
    for (const l of [this.lifts.L, this.lifts.R]) l[0] = l[1] = 0;
  }
  act(what: ((a: Actor) => void) | undefined, weight: number): void { if (what && weight > 0) { this.w = weight; what(this); } }

  arm(side: Side, fwd: number, abd: number, bend: number, w = 1, exact = false): void {
    const k = exact ? 1 : this.flair;
    const c = (this.hands[this.used++] ??= ['L', 0, 0, 0, 0]);
    c[0] = side; c[1] = 0.05 + (fwd - 0.05) * k; c[2] = 0.16 + (abd - 0.16) * k; c[3] = 0.3 + (bend - 0.3) * k; c[4] = w * this.w;
  }
  arms(fwd: number, abd: number, bend: number, w = 1, exact = false): void { this.arm('L', fwd, abd, bend, w, exact); this.arm('R', fwd, abd, bend, w, exact); }
  chest(pitch: number, roll = 0, w = 1): void {
    const k = w * this.w * this.flair;
    this.b.chestRot.multiply(q.setFromAxisAngle(AX, pitch * k)).multiply(q.setFromAxisAngle(AZ, -roll * k));
  }
  head(pitch: number, yaw = 0, roll = 0, w = 1): void {
    const k = w * this.w * this.flair;
    this.b.headRot.multiply(q.setFromAxisAngle(AY, yaw * k)).multiply(q.setFromAxisAngle(AX, pitch * k)).multiply(q.setFromAxisAngle(AZ, -roll * k));
  }
  hips(down: number, side = 0, w = 1): void { this.b.hipsPos.y -= down * w * this.w; this.b.hipsPos.x += side * w * this.w; }
  foot(side: Side, up: number, back = 0, w = 1): void { this.lifts[side][0]! += up * w * this.w; this.lifts[side][1]! += back * w * this.w; }
  heels(angle: number, w = 1): void { this.heel += angle * w * this.w; }
  jump(height: number): void { this.up += height * this.w; }
  turn(angle: number): void { this.round += angle; }

  /** Feet come first: the pelvis is fitted to them afterwards. */
  feet(b: PoseBuilder, ground: { L: number; R: number }): void {
    for (const s of ['L', 'R'] as const) {
      const [up, back] = this.lifts[s] as [number, number];
      if (this.heel) {
        const toe = tmp.copy(TOE).applyQuaternion(b.footRot[s]).add(b.foot[s]);
        b.footRot[s].multiply(q.setFromAxisAngle(AX, this.heel * ground[s]));
        b.foot[s].copy(toe).sub(was.copy(TOE).applyQuaternion(b.footRot[s]));
      }
      b.foot[s].y += up; b.foot[s].z += back; // a right-footer runs towards -z, so back is +z
    }
  }
  finish(b: PoseBuilder): void {
    for (let i = 0; i < this.used; i++) { const [side, fwd, abd, bend, w] = this.hands[i]!; if (w > 0) armBlend(b, side, fwd, abd, bend, w); }
    if (this.up) { b.hipsPos.y += this.up; for (const s of ['L', 'R'] as const) { b.foot[s].y += this.up; b.hand[s].y += this.up; } }
    if (this.round) {
      const c = was.copy(b.hipsPos), about = (v: Vector3) => v.sub(c).applyAxisAngle(AY, this.round).add(c);
      for (const s of ['L', 'R'] as const) {
        about(b.foot[s]); about(b.hand[s]); b.kneePole[s].applyAxisAngle(AY, this.round); b.elbowPole[s].applyAxisAngle(AY, this.round);
        b.footRot[s].premultiply(q.setFromAxisAngle(AY, this.round));
      }
      for (const r of [b.hipsRot, b.chestRot, b.headRot]) r.premultiply(q.setFromAxisAngle(AY, this.round));
    }
  }
}

const AY = new Vector3(0, 1, 0);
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
