import { clamp } from '../mathx';
import { CueBuffer, looksFaked, readKeeper } from '../ai/perception';
import { Rng } from '../rng';
import type { KickSim } from '../session';
import type { KeeperCues, ShooterCues, Technique } from '../types';
import type { Move } from './duelKick';

/**
 * Models of two people in a duel, for tuning and tests. They see only bodies, `SEE` seconds late, and need `ACT` seconds
 * to finish a flick or swipe; both in real time, plus the network.
 */
export type TakerPlan = 'early' | 'commit' | 'watch' | 'look' | 'patient';
export type KeeperPlan = 'guess' | 'timed' | 'read' | 'fake' | 'stay' | 'late';
export const TAKER_PLANS: readonly TakerPlan[] = ['early', 'commit', 'watch', 'look', 'patient'];
export const KEEPER_PLANS: readonly KeeperPlan[] = ['guess', 'timed', 'read', 'fake', 'stay', 'late'];
const SEE = 0.26, ACT = 0.13;

export class TakerPerson {
  private readonly eyes: CueBuffer<KeeperCues>; private readonly rng: Rng; private side: number; private readonly high: boolean; private readonly at: number; private looked = false; private faked = false; private decide: number | null = null; private done = false;
  constructor(private readonly plan: TakerPlan, seed: number, lag = 0.06, private readonly technique: Technique = 'inside') {
    const r = this.rng = new Rng(seed); this.eyes = new CueBuffer(SEE + lag); this.side = r.chance(0.5) ? 1 : -1; this.high = r.chance(0.35);
    this.at = plan === 'early' ? r.range(-0.75, -0.5) : plan === 'commit' || plan === 'look' ? r.range(-0.3, -0.16) : -0.075 + r.gauss() * 0.02;
  }
  act(s: KickSim, real: number): Move | null {
    this.eyes.push(real, s.keeper.cues);
    if (this.done) return null;
    if (this.plan === 'look' && !this.looked && s.t > -1.1) { this.looked = true; return { k: 'look', dir: this.side > 0 ? -1 : 1 }; }
    if ((this.plan === 'watch' || this.plan === 'patient') && this.decide === null) {
      const c = this.eyes.at(real)?.cues, load = c ? readKeeper(c) : 0, fake = c ? looksFaked(c) : 0;
      if (load) { this.side = -load; this.decide = real + ACT; }
      // People fall for a good fake step about half the time; the patient ones rarely.
      else if (fake && !this.faked && s.t > -0.75) { this.faked = true; if (this.rng.chance(this.plan === 'patient' ? 0.15 : 0.5)) { this.side = -fake; this.decide = real + ACT; } }
    }
    if (s.t < (this.decide === null ? this.at : -9) || (this.decide !== null && real < this.decide)) return null;
    if (s.t < -0.98) return null;
    this.done = true; const r = this.rng;
    return { k: 'shot', shot: { technique: this.technique, aim: { x: this.side * 2.75 + r.gauss() * 0.42, y: this.high ? Math.max(0.2, 1.55 + r.gauss() * 0.28) : Math.max(0.15, 0.55 + r.gauss() * 0.18) }, power: clamp(0.62 + r.gauss() * 0.14, 0.2, 1), curl: 0 } };
  }
}
export class KeeperPerson {
  private readonly eyes: CueBuffer<ShooterCues>; private readonly rng: Rng; private side: number; private readonly at: number; private faked = false; private done = false; private seen: number | null = null;
  constructor(private readonly plan: KeeperPlan, seed: number, lag = 0.06) {
    const r = this.rng = new Rng(seed); this.eyes = new CueBuffer(SEE + lag); this.side = r.chance(0.5) ? 1 : -1;
    this.at = plan === 'guess' ? r.range(-0.42, -0.24) : plan === 'timed' ? r.range(-0.21, -0.13) : plan === 'fake' ? r.range(-0.24, -0.14) : plan === 'late' ? r.range(0, 0.05) : r.range(-0.17, -0.09);
  }
  act(s: KickSim, real: number): Move | null {
    this.eyes.push(real, s.shooter.cues);
    if (this.done) return null;
    if (this.plan === 'fake' && !this.faked && s.t > -0.62) { this.faked = true; return { k: 'feint', dir: this.side > 0 ? -1 : 1 }; }
    const c = this.eyes.at(real)?.cues, r = this.rng;
    // The turn of the hips says it; eyes and shoulders only suggest it.
    if (c && this.plan !== 'guess' && this.plan !== 'timed' && this.plan !== 'stay') {
      const hips = c.hipYaw + r.gauss() * 0.02;
      if (Math.abs(hips) > 0.07) { this.side = Math.sign(hips); this.seen ??= real; } else if (this.seen === null && this.plan === 'read' && Math.abs(c.gazeYaw) > 0.12) this.side = Math.sign(c.gazeYaw);
    }
    if (s.t < this.at && !(this.seen !== null && real > this.seen + ACT && s.t > -0.17)) return null;
    this.done = true;
    if (this.plan === 'stay') return { k: 'dive', x: r.gauss() * 0.2, y: 1 };
    // Whoever saw the kick saw its height as well; a blind dive goes in between.
    const y = this.seen === null ? 0.95 : c && c.trunkLean < -0.03 ? 1.5 : 0.6;
    return { k: 'dive', x: this.side * clamp(2.6 + r.gauss() * 0.3, 1.8, 3.3), y: y + r.gauss() * 0.12 };
  }
}
