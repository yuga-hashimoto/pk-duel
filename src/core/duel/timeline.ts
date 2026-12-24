import { DT } from '../constants';
import type { DifficultyConfig } from '../difficulty';
import { lerp, smooth } from '../mathx';

/** Rules of a kick between two people. Neither side gets help the other does not. */
export const DUEL: DifficultyConfig = {
  tell: 1, tellLead: 0.44, keeperLoad: 0.24, feintRate: 0.7, feintStrength: 0.9, reaction: 0.25, cueNoise: 0.075, shotSigma: 0.32, speed: [19, 23],
  memory: 0.5, punish: 0.6, bait: 0.45, window: 0.012, errorScale: 1, handAssist: 0.45, cpuHands: 0.2, focus: 0.5,
};
/** Against people a dive takes as long as in reality: whoever wants the corner has to go before the ball is struck. */
export const BODY = { load: 0.07, spring: 0.88 };
/** Dives after this moment cannot reach anything any more, so the verdict is certain. */
export const LAST_INPUT = 0.16;

/** How fast time runs at moment t of a kick. The same for both players, so nobody can stretch it. */
export function paceAt(t: number, slow = DUEL.focus): number {
  return lerp(1, slow, smooth(-0.85, -0.65, t) * (1 - smooth(0, 0.08, t)));
}

/** Maps steps of the simulation to real seconds since the first step of the run-up, and back. */
export class Timeline {
  private readonly at: number[] = [0];
  constructor(readonly start: number, private readonly slow = DUEL.focus) {}
  /** seconds after the start at which step n is due */
  realAt(n: number): number {
    while (this.at.length <= n) { const i = this.at.length; this.at.push(this.at[i - 1]! + DT / paceAt(this.start + (i - 1) * DT, this.slow)); }
    return this.at[Math.max(0, n)]!;
  }
  /** the last step that is due after so many seconds */
  stepAt(real: number): number {
    if (real <= 0) return 0;
    let lo = 0, hi = Math.floor(real / DT) + 1; // time never runs faster than reality
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.realAt(mid) <= real) lo = mid; else hi = mid - 1; }
    return lo;
  }
  timeOf(step: number): number { return this.start + step * DT; }
  stepOf(t: number): number { return Math.ceil((t - this.start) / DT - 1e-6); }
}
