import type { DifficultyConfig } from '../difficulty';
import { clamp, lerp } from '../mathx';
import type { FeintKind } from '../motion/keeperMotion';
import type { Rng } from '../rng';
import type { KeeperProfile, Strategy } from '../roster';
import type { Habits } from '../stats';
import type { DecisionLog, ShooterCues, Vec2 } from '../types';
import { CueBuffer, readShooter } from './perception';

export type KeeperAction = { type: 'feint'; kind: FeintKind; dir: -1 | 1; strength: number } | { type: 'dive'; target: Vec2 } | { type: 'shuffle'; x: number };
/** What keepers generally expect from penalties before knowing the shooter. */
const GENERIC = [0.24, 0.09, 0.24, 0.17, 0.08, 0.18];
const KINDS: readonly FeintKind[] = ['lean', 'step', 'arms', 'bounce'];

/** CPU goalkeeper. Plans feints and a moment to go; the side comes from habits plus delayed, noisy body reading. */
export class KeeperAI {
  readonly strategy: Strategy;
  log: DecisionLog | null = null;
  private readonly eyes: CueBuffer<ShooterCues>;
  private readonly commitAt: number;
  private readonly plan: { t: number; kind: FeintKind; dir: -1 | 1; strength: number }[] = [];
  private readonly prior: number[];
  private belief: number[];
  private high = 0.4; private aimX = 0; private trust = 0;
  private nextLook = -9;

  constructor(me: KeeperProfile, private readonly cfg: DifficultyConfig, past: Habits, private readonly rng: Rng) {
    const s = me.strategy;
    this.strategy = (['early', 'read', 'hold'] as const)[rng.weighted([s.early, s.read, s.hold])]!;
    this.eyes = new CueBuffer<ShooterCues>(cfg.reaction);
    const mem = cfg.memory * past.weight * 0.85;
    this.prior = GENERIC.map((g, i) => lerp(g, past.shots[i]!, mem) * (1 + me.bias * ((i % 3) - 1) * 0.6));
    this.belief = [...this.prior];
    // Later is better for reading but costs reach: the load has to be over in time.
    const latest = -cfg.keeperLoad + 0.02;
    this.commitAt = this.strategy === 'early' ? latest - rng.range(0.1, 0.24) : this.strategy === 'read' ? latest - rng.range(0, 0.07) : rng.range(-0.12, 0);
    let t = -rng.range(1.35, 1.6);
    while (t < this.commitAt - 0.42) {
      if (rng.chance(cfg.feintRate * lerp(0.35, 1, me.trickery))) {
        this.plan.push({ t, kind: KINDS[rng.weighted([1, 1, 0.7, 0.5])]!, dir: rng.chance(0.5) ? 1 : -1, strength: clamp(cfg.feintStrength * rng.range(0.75, 1.1), 0, 1) });
      }
      t += rng.range(0.42, 0.7);
    }
  }

  act(t: number, cues: ShooterCues): KeeperAction | null {
    this.eyes.push(t, cues);
    if (this.log) return null;
    if (t >= this.nextLook) { this.look(t); this.nextLook = t + 0.04; }
    if (t >= this.commitAt) return this.commit(t);
    const f = this.plan[0];
    if (f && t >= f.t) { this.plan.shift(); return { type: 'feint', kind: f.kind, dir: f.dir, strength: f.strength }; }
    return null;
  }

  private look(t: number): void {
    const seen = this.eyes.at(t);
    if (!seen) return;
    const g = readShooter(seen.cues, seen.t, this.cfg.cueNoise, this.rng, 0.5 - 0.2 * this.cfg.memory);
    if (g.trust <= 0) return;
    this.aimX = lerp(this.aimX, g.x, 0.5); this.trust = g.trust;
    this.high = lerp(this.high, g.high, 0.4);
    const sigma = lerp(3.2, 1.15, g.trust);
    this.belief = this.prior.map((p, i) => {
      const cx = ((i % 3) - 1) * 2.45, up = i > 2 ? this.high : 1 - this.high;
      return p * Math.exp(-((this.aimX - cx) ** 2) / (2 * sigma * sigma)) * (0.35 + up);
    });
  }

  private commit(t: number): KeeperAction {
    const col = [0, 1, 2].map((c) => this.belief[c]! + this.belief[c + 3]!);
    if (this.strategy === 'hold') col[1]! *= 3.2; else col[1]! *= 0.6;
    // Softmax-like choice: strong evidence wins, close calls stay human.
    const pow = lerp(2.2, 4.5, this.cfg.memory * 0.5 + this.trust * 0.5);
    const c = this.rng.weighted(col.map((v) => v ** pow)), side = c - 1;
    const up = this.belief[c + 3]! / (this.belief[c]! + this.belief[c + 3]!);
    const x = side === 0 ? clamp(this.aimX * 0.2, -0.35, 0.35) : side * lerp(2.6, clamp(this.aimX * side, 2, 3.2), 0.5 * this.trust);
    const y = clamp(lerp(0.4, 1.75, up) + this.rng.gauss() * 0.12, 0.25, 2.2);
    const target = { x: x + this.rng.gauss() * 0.12, y };
    this.log = { by: 'keeper', lockedAt: t, reactionDelay: this.cfg.reaction, newestObservation: this.eyes.newest, target, strategy: this.strategy };
    return { type: 'dive', target };
  }
}
