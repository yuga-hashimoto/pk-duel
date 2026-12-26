import { DT, LAST_RELEASE } from '../constants';
import type { DifficultyConfig } from '../difficulty';
import { lerp, smooth } from '../mathx';

/** Rules of a kick between two people. Neither side gets help the other does not. */
export const DUEL: DifficultyConfig = {
  tell: 1, tellLead: 0.44, keeperLoad: 0.24, feintRate: 0.7, feintStrength: 0.9, reaction: 0.25, cueNoise: 0.075, shotSigma: 0.32, speed: [19, 23],
  memory: 0.5, punish: 0.6, bait: 0.45, window: 0.012, errorScale: 1, handAssist: 0.45, cpuHands: 0.2, focus: 0.5,
};
/** Seconds that a push-off takes longer than against the CPU. Against people a dive takes as long as in reality: whoever wants the corner has to go before the ball is struck. */
export const HEAVY = 0.07;
/** Dives after this moment cannot reach anything any more, so the verdict is certain. */
export const LAST_INPUT = 0.16;

/** A team without its owner plays by the same rules; only its eyes, hands and nerve depend on the level (0..1). */
export const cpuConfig = (level: number): DifficultyConfig => ({
  ...DUEL, reaction: lerp(0.36, 0.2, level), cueNoise: lerp(0.13, 0.05, level), shotSigma: lerp(0.44, 0.24, level), memory: lerp(0.3, 1, level), punish: lerp(0.2, 0.9, level), bait: lerp(0.7, 0.3, level), feintRate: lerp(0.35, 0.85, level), cpuHands: lerp(0.16, 0.42, level), tell: lerp(1.1, 0.8, level), tellLead: lerp(0.42, 0.13, level),
  lock: lerp(-0.3, -0.21, level), lead: 0.12, waits: lerp(0.15, 0.75, level), speed: [lerp(17, 21, level), lerp(20, 25, level)],
});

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
/** The last step whose flick still decides the kick. */
export const lastShot = (line: Timeline): number => line.stepOf(LAST_RELEASE) - 1;
