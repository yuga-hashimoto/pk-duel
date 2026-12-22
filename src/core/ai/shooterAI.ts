import type { DifficultyConfig } from '../difficulty';
import { clamp, lerp } from '../mathx';
import type { Deception, ShooterPlan } from '../motion/shooterMotion';
import type { Rng } from '../rng';
import type { ShooterProfile } from '../roster';
import { ZONES, type Habits } from '../stats';
import type { DecisionLog, KeeperCues, KickCommand, Technique, Vec2 } from '../types';
import { CueBuffer, readKeeper } from './perception';

/** The CPU never changes its mind after this moment, which is before its plant foot lands. */
export const SHOOTER_LOCK = -0.3;

/** CPU penalty taker: picks a corner from its own taste and your diving habits, hides it, and may punish an early dive. */
export class ShooterAI {
  aim: Vec2;
  technique: Technique;
  readonly power: number;
  readonly plan: ShooterPlan;
  log: DecisionLog | null = null;
  switched = false;
  private readonly eyes: CueBuffer<KeeperCues>;
  private readonly punishes: boolean;

  constructor(private readonly me: ShooterProfile, private readonly cfg: DifficultyConfig, past: Habits, private readonly rng: Rng) {
    this.eyes = new CueBuffer<KeeperCues>(cfg.reaction);
    this.punishes = rng.chance(cfg.punish);
    const mem = cfg.memory * past.weight;
    const weights = me.zones.map((w, i) => {
      const dive = past.dives[i % 3]!; // where you like to go
      return w * lerp(1, clamp((1 - dive) * 1.5, 0.15, 1.5) ** 1.6, mem);
    });
    const zone = ZONES[rng.weighted(weights)]!;
    this.aim = this.point(zone.col, zone.row);
    const central = past.dives[1];
    const chip = me.panenka * (1 + mem * (central < 0.15 ? 2.5 : 0));
    this.technique = rng.chance(chip) ? 'panenka' : rng.chance(me.instep) ? 'instep' : 'inside';
    if (this.technique === 'panenka') this.aim = { x: rng.range(-0.25, 0.25), y: rng.range(1.3, 1.75) };
    this.power = clamp(lerp(0.55, 0.88, me.power) + rng.range(-0.08, 0.08), 0.4, 0.95);
    this.plan = this.makePlan();
  }

  private point(col: number, row: number): Vec2 {
    const { rng } = this, wide = lerp(2.5, 3.12, this.me.accuracy);
    return { x: col === 0 ? rng.range(-0.6, 0.6) : col * clamp(wide + rng.range(-0.35, 0.12), 2, 3.22), y: row ? rng.range(1.6, 2.02) : rng.range(0.25, 0.6) };
  }

  private makePlan(): ShooterPlan {
    const { me, cfg, rng } = this;
    const lying = rng.chance(cfg.feintRate * lerp(0.3, 1.1, me.trickery));
    const fakeX = Math.abs(this.aim.x) < 1 ? rng.range(2, 3) * (rng.chance(0.5) ? 1 : -1) : -Math.sign(this.aim.x) * rng.range(2, 3);
    const deception: Deception = lying
      ? { fakeX, gaze: cfg.feintStrength, shoulders: rng.chance(me.trickery * cfg.feintRate) ? cfg.feintStrength : 0 }
      : { fakeX: 0, gaze: 0, shoulders: 0 };
    const stutters = rng.chance(me.stutter * lerp(0.4, 1, cfg.feintRate)) ? [rng.chance(0.5) ? 2 : 1] : [];
    return { foot: me.foot, duration: me.duration + rng.range(-0.12, 0.15) + stutters.length * 0.16, angle: me.angle, stutters, bounce: me.bounce, tell: cfg.tell, tellLead: cfg.tellLead, deception };
  }

  act(t: number, keeper: KeeperCues): void {
    this.eyes.push(t, keeper);
    if (this.log) return;
    const seen = this.eyes.at(t);
    if (seen && this.punishes && !this.switched) {
      const side = readKeeper(seen.cues);
      const near = Math.abs(this.aim.x) < 1 || Math.sign(this.aim.x) === side;
      if (side !== 0 && near) { this.aim = this.point(-side, this.rng.chance(0.7) ? 0 : 1); this.technique = 'inside'; this.switched = true; }
    }
    if (t >= SHOOTER_LOCK) {
      this.log = { by: 'shooter', lockedAt: t, reactionDelay: this.cfg.reaction, newestObservation: this.eyes.newest, target: { ...this.aim }, strategy: this.switched ? 'punish' : 'plan' };
    }
  }

  /** Execution error is drawn here, before contact, from skill and pressure only. */
  command(pressure: number): { command: KickCommand; target: Vec2; speed: number } {
    const { me, cfg, rng } = this;
    const nerve = 1 + pressure * (1 - me.composure) * 1.3;
    const sigma = cfg.shotSigma * lerp(1.15, 0.6, me.accuracy) * nerve * (this.technique === 'instep' ? 1.15 : 0.95) * 0.8;
    const target = { x: this.aim.x + rng.gauss() * sigma, y: Math.max(0.11, this.aim.y + rng.gauss() * sigma * 0.9) };
    const speed = this.technique === 'panenka' ? 12.5 : lerp(cfg.speed[0], cfg.speed[1], clamp(lerp(this.power, me.power, 0.5) * (this.technique === 'instep' ? 1.1 : 0.85), 0, 1));
    return { command: { aim: this.aim, power: this.power, timingError: 0, aimDrift: 0, technique: this.technique, curl: 0 }, target, speed };
  }
}
