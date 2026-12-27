import type { DifficultyConfig } from '../difficulty';
import { launch, RUN_UPS, TECHNIQUES, type Launch } from '../kick';
import { clamp, lerp } from '../mathx';
import type { Deception, ShooterPlan } from '../motion/shooterMotion';
import { flairOf, FORMS } from '../motion/forms';
import { zonesFor } from '../realData';
import type { Rng } from '../rng';
import type { ShooterProfile } from '../roster';
import { ZONES, type Habits } from '../stats';
import type { DecisionLog, KeeperCues, KickCommand, RunUp, Technique, Vec2 } from '../types';
import { CueBuffer, looksFaked, readKeeper } from './perception';

/** The CPU never changes its mind after this moment, which is before its plant foot lands. */
export const SHOOTER_LOCK = -0.3;
/** Nothing you do may hide the late tells for longer than this. */
const MIN_LEAD = 0.41;
const MISHIT = 0.22, MISHIT_SIZE = 8;

const pick = <K extends string>(rng: Rng, w: Readonly<Partial<Record<K, number>>>): K => {
  const e = Object.entries(w) as [K, number][];
  return e[rng.weighted(e.map((x) => x[1]))]![0];
};

/** CPU penalty taker: picks a kick and a corner from its own repertoire and your diving habits, hides it, and may punish an early dive. */
export class ShooterAI {
  aim: Vec2;
  technique: Technique;
  readonly runUp: RunUp;
  readonly power: number;
  readonly plan: ShooterPlan;
  log: DecisionLog | null = null;
  switched = false;
  /** fell for a fake step */
  baited = false;
  private readonly eyes: CueBuffer<KeeperCues>;
  private readonly punishes: boolean;
  private sawFake = false;

  constructor(private readonly me: ShooterProfile, private readonly cfg: DifficultyConfig, past: Habits, private readonly rng: Rng, private readonly forced: Technique | null = null, run?: RunUp) {
    this.eyes = new CueBuffer<KeeperCues>(cfg.reaction);
    this.punishes = rng.chance(cfg.punish * lerp(0.5, 1.4, me.waits));
    const mem = cfg.memory * past.weight, central = past.dives[1];
    this.technique = forced ?? pick(rng, { ...me.kicks, ...(me.kicks.panenka ? { panenka: me.kicks.panenka * (1 + mem * (central < 0.15 ? 1.5 : 0)) } : {}) });
    this.runUp = run ?? FORMS[me.form].runUp;
    rng.next(); // the draw that once picked a run-up stays: without it every seeded kick after it would change, and the balance with it
    const weights = zonesFor(me.zones, me.foot).map((w, i) => {
      const dive = past.dives[i % 3]!; // where you like to go
      return w * lerp(1, clamp((1 - dive) * 1.5, 0.15, 1.5) ** 1.6, mem);
    });
    const zone = ZONES[rng.weighted(weights)]!;
    this.aim = this.technique === 'panenka' ? { x: rng.range(-0.3, 0.3), y: rng.range(1.3, 1.75) } : this.point(zone.col, zone.row);
    this.power = clamp(lerp(0.5, 0.9, me.power) + rng.range(-0.12, 0.12), 0.3, 1);
    this.plan = this.makePlan();
  }

  private point(col: number, row: number): Vec2 {
    const { rng } = this, wide = lerp(2.65, 3.05, this.me.accuracy), low = this.technique === 'low';
    return { x: col === 0 ? rng.range(-0.7, 0.7) : col * clamp(wide + rng.range(-0.75, 0.3), 1.7, 3.4), y: low ? 0.15 : row ? rng.range(1.35, 2.12) : rng.range(0.2, 0.85) };
  }

  private makePlan(): ShooterPlan {
    const { me, cfg, rng } = this, run = RUN_UPS[this.runUp], spec = TECHNIQUES[this.technique];
    const lying = rng.chance(cfg.feintRate * lerp(0.3, 1.1, me.trickery));
    const fakeX = Math.abs(this.aim.x) < 1 ? rng.range(2, 3) * (rng.chance(0.5) ? 1 : -1) : -Math.sign(this.aim.x) * rng.range(2, 3);
    const deception: Deception = lying
      ? { fakeX, gaze: cfg.feintStrength, shoulders: rng.chance(me.trickery * cfg.feintRate) ? cfg.feintStrength : 0 }
      : { fakeX: 0, gaze: 0, shoulders: 0 };
    const base = this.runUp === 'normal' ? me.duration : run.duration;
    return {
      foot: me.foot, duration: base + rng.range(-0.1, 0.12), angle: FORMS[me.form].angle ?? lerp(me.angle, spec.angle, 0.5), form: me.form, flair: flairOf(me.id), stutters: run.stutters, holdBack: 0.34, hop: run.hop, bounce: me.bounce, scale: me.height,
      tell: cfg.tell * spec.tell, tellLead: Math.max(cfg.lead ?? MIN_LEAD, cfg.tellLead - run.hide), deception,
    };
  }

  act(t: number, keeper: KeeperCues): void {
    this.eyes.push(t, keeper);
    if (this.log) return;
    const seen = this.eyes.at(t);
    if (seen && !this.sawFake) this.meetFake(looksFaked(seen.cues));
    if (seen && this.punishes && !this.switched) {
      const side = readKeeper(seen.cues);
      const near = Math.abs(this.aim.x) < 1 || Math.sign(this.aim.x) === side;
      if (side !== 0 && near) { if(!this.forced)this.technique = 'inside'; this.aim = this.point(-side, this.rng.chance(0.7) ? 0 : 1); this.switched = true; }
    }
    if (t >= (this.cfg.lock ?? SHOOTER_LOCK)) {
      this.log = { by: 'shooter', lockedAt: t, reactionDelay: this.cfg.reaction, newestObservation: this.eyes.newest, target: { ...this.aim }, strategy: this.switched ? 'punish' : this.baited ? 'baited' : 'plan' };
    }
  }

  /** A convincing fake step can change the aim, but a forced practice technique cannot change. One look per kick. */
  private meetFake(side: -1 | 0 | 1): void {
    if (side === 0) return;
    this.sawFake = true;
    if (!this.rng.chance(this.cfg.bait * lerp(0.75, 1.3, this.me.waits))) return;
    this.baited = true;
    if (this.technique === 'panenka'&&!this.forced) this.technique = 'inside';
    if (Math.abs(this.aim.x) < 1 || Math.sign(this.aim.x) === side) this.aim = this.point(-side, this.rng.chance(0.75) ? 0 : 1);
  }

  /** Execution error is drawn here, before contact, from skill and pressure only. */
  command(pressure: number): Launch & { command: KickCommand; target: Vec2; speed: number } {
    const { me, cfg, rng, technique } = this, spec = TECHNIQUES[technique], run = RUN_UPS[this.runUp];
    const nerve = 1 + pressure * (1 - me.composure) * 1.3;
    // Even the best scuff one now and then: real penalties miss the target or hit the frame 9 times in 100.
    const scuffed = rng.chance(MISHIT * nerve) ? MISHIT_SIZE : 1;
    const sigma = scuffed * cfg.shotSigma * lerp(1.15, 0.6, me.accuracy) * nerve * Math.sqrt(spec.sigma) * run.sigma * 0.8;
    const target = { x: this.aim.x + rng.gauss() * sigma, y: technique === 'low' ? 0.15 : Math.max(0.11, this.aim.y + rng.gauss() * sigma * 0.9) };
    const speed = technique === 'panenka' ? spec.speed[0] : lerp(cfg.speed[0], cfg.speed[1], clamp(lerp(this.power, me.power, 0.5) * 0.95, 0, 1)) * spec.pace * run.speed;
    return { command: { aim: this.aim, power: this.power, timingError: 0, technique, curl: 0 }, target, speed, ...launch(technique, target, speed, me.foot, this.power, 0, rng) };
  }
}
