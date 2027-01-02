import type { DifficultyConfig } from '../difficulty';
import { clamp, lerp } from '../mathx';
import type { FeintKind } from '../motion/keeperMotion';
import type { Rng } from '../rng';
import type { KeeperProfile, Strategy } from '../roster';
import type { Habits } from '../stats';
import { REAL, zonesFor } from '../realData';
import type { DecisionLog, Foot, ShooterCues, Vec2 } from '../types';
import { CueBuffer, readShooter } from './perception';

export type KeeperAction = { type: 'feint'; kind: FeintKind; dir: -1 | 1; strength: number } | { type: 'dive'; target: Vec2 } | { type: 'shuffle'; x: number };
/** Share of kicks on which a keeper stays although nothing speaks for it. */
const STAYS = 0.05;
const KINDS: readonly FeintKind[] = ['lean', 'step', 'arms', 'bounce'];
/** From this memory on a keeper learns that you stroke the ball: then he now and then waits to see it before he goes. */
const KNOWS = 0.5;
/** `soft`: `Habits.soft`, so nobody waits for a ball you have never played. */
export const waitsForBall = (memory: number, soft: number): number => memory < KNOWS ? 0 : (0.14 + 0.18 * memory) * soft;

/** CPU goalkeeper. Plans feints and a moment to go; the side comes from habits plus delayed, noisy body reading. */
export class KeeperAI {
  readonly strategy: Strategy;
  log: DecisionLog | null = null;
  private readonly eyes: CueBuffer<ShooterCues>;
  private commitAt: number;
  private readonly nervous: boolean;
  private readonly stays: boolean;
  private readonly plan: { t: number; kind: FeintKind; dir: -1 | 1; strength: number }[] = [];
  private readonly prior: number[];
  private belief: number[];
  private high = 0.4; private aimX = 0; private trust = 0;
  private nextLook = -9;
  /** set on seeing the ball first: too late for a hard one, in good time for a soft one */
  private patient = false;

  constructor(me: KeeperProfile, private readonly cfg: DifficultyConfig, past: Habits, private readonly rng: Rng, foot: Foot = 'right', offset = 0,
    /** The taker decides at the last moment, so a body that points nowhere says nothing rather than "down the middle". */
    private readonly hides = false, /** a draw of its own, so that every other kick stays as it was */ patience = 1) {
    const s = me.strategy;
    this.strategy = (['early', 'read', 'late', 'hold'] as const)[rng.weighted([s.early, s.read, s.late, s.hold])]!;
    this.eyes = new CueBuffer<ShooterCues>(cfg.reaction);
    const mem = clamp(cfg.memory * me.study * past.weight * 0.85, 0, 0.92), open = offset > 0.2 ? -1 : offset < -0.2 ? 1 : 0;
    // Before knowing you: what professionals do with this foot. A keeper who leaves a gap expects you to take it.
    this.prior = zonesFor(REAL.zones, foot).map((g, i) => lerp(g, past.shots[i]!, mem) * (1 + (me.bias * 0.6 + open * 0.45) * ((i % 3) - 1)));
    this.belief = [...this.prior];
    // Nobody forgets a chip or a ball down the middle: the more often you go there, the more often a keeper just stands.
    this.stays = this.strategy === 'hold' || rng.chance(clamp(STAYS + Math.max(cfg.memory, 0.7) * past.weight * (past.shots[1]! + past.shots[4]! - 0.33) * 1.3, 0, 0.8));
    // Later is better for reading but costs reach: the load has to be over in time.
    const latest = -cfg.keeperLoad * me.quick + 0.02;
    this.nervous = this.strategy === 'early' && rng.chance(0.85 * (1 - me.patience));
    this.commitAt = this.strategy === 'early' ? latest - rng.range(0.1, 0.24) : this.strategy === 'read' ? latest - rng.range(0, 0.07) : this.strategy === 'late' ? rng.range(-0.05, 0.02) : rng.range(-0.12, 0);
    // Good keepers know that you are waiting for them, and sometimes wait longer than you can.
    if (hides && rng.chance(cfg.waits ?? 0.25 * cfg.memory)) this.commitAt = Math.max(this.commitAt, rng.range(-0.1, -0.02));
    if (hides && patience < waitsForBall(cfg.memory, past.soft)) { this.patient = true; this.commitAt = Infinity; }
    let t = -rng.range(1.35, 1.6);
    while (t < Math.min(this.commitAt, 0) - 0.42) {
      if (rng.chance(cfg.feintRate * lerp(0.35, 1, me.trickery))) {
        this.plan.push({ t, kind: KINDS[rng.weighted([...me.feints])]!, dir: rng.chance(0.5) ? 1 : -1, strength: clamp(cfg.feintStrength * rng.range(0.75, 1.1), 0, 1) });
      }
      t += rng.range(0.42, 0.7);
    }
  }

  /** `sight`: where the struck ball is heading, once it is in the air. */
  act(t: number, cues: ShooterCues, sight: (() => Vec2 | null) | null = null): KeeperAction | null {
    this.eyes.push(t, cues);
    if (this.log) return null;
    if (t >= this.nextLook) { this.look(t); this.nextLook = t + 0.04; }
    // Someone set on going early cannot hold the dive when the run-up stops in front of them.
    if (this.nervous && t > -1.05 && t < this.commitAt - 0.1 && (this.eyes.at(t)?.cues.pause ?? 0) > 0.7) this.commitAt = t + 0.06;
    // A body's reaction time after contact the ball itself has said where it goes.
    if (this.patient && t >= this.cfg.reaction) { const at = sight?.(); if (at) return this.go(t, at); }
    if (t >= this.commitAt) return this.commit(t);
    const f = this.plan[0];
    if (f && t >= f.t) { this.plan.shift(); return { type: 'feint', kind: f.kind, dir: f.dir, strength: f.strength }; }
    return null;
  }

  private look(t: number): void {
    const seen = this.eyes.at(t);
    if (!seen) return;
    const g = readShooter(seen.cues, seen.t, this.cfg.cueNoise, this.rng, 0.5 - 0.2 * this.cfg.memory);
    if (g.trust <= 0 || (this.hides && Math.abs(seen.cues.hipYaw) < 0.03)) return;
    this.aimX = lerp(this.aimX, g.x, 0.5); this.trust = g.trust;
    this.high = lerp(this.high, g.high, 0.4);
    const sigma = lerp(3.2, 1.15, g.trust);
    this.belief = this.prior.map((p, i) => {
      const cx = ((i % 3) - 1) * 2.45, up = i > 2 ? this.high : 1 - this.high;
      return p * Math.exp(-((this.aimX - cx) ** 2) / (2 * sigma * sigma)) * (0.35 + up);
    });
  }

  private go(t: number, at: Vec2): KeeperAction {
    const target = { x: at.x + this.rng.gauss() * 0.12, y: clamp(at.y + this.rng.gauss() * 0.12, 0.25, 2.2) };
    this.log = { by: 'keeper', lockedAt: t, reactionDelay: this.cfg.reaction, newestObservation: this.eyes.newest, target, strategy: this.strategy };
    return { type: 'dive', target };
  }

  private commit(t: number): KeeperAction {
    const col = [0, 1, 2].map((c) => this.belief[c]! + this.belief[c + 3]!);
    if (this.stays) col[1]! *= 40; else col[1]! *= 0.6;
    // Softmax-like choice: strong evidence wins, close calls stay human.
    const pow = lerp(2.2, 4.5, this.cfg.memory * 0.5 + this.trust * 0.5);
    const c = this.rng.weighted(col.map((v) => v ** pow)), side = c - 1;
    const up = this.belief[c + 3]! / (this.belief[c]! + this.belief[c + 3]!);
    const x = side === 0 ? clamp(this.aimX * 0.2, -0.35, 0.35) : side * lerp(2.6, clamp(this.aimX * side, 2, 3.2), 0.5 * this.trust);
    // Without a sign of the height a keeper picks one instead of diving in between.
    const lift = this.hides && this.trust === 0 ? (this.rng.chance(clamp(up * 1.5, 0.15, 0.85)) ? 0.92 : 0.08) : up;
    const y = clamp(lerp(0.4, 1.75, lift) + this.rng.gauss() * 0.12, 0.25, 2.2);
    const target = { x: x + this.rng.gauss() * 0.12, y };
    this.log = { by: 'keeper', lockedAt: t, reactionDelay: this.cfg.reaction, newestObservation: this.eyes.newest, target, strategy: this.strategy };
    return { type: 'dive', target };
  }
}
