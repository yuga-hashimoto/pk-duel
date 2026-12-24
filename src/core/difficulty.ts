import type { Difficulty } from './types';

export interface DifficultyConfig {
  /** amplitude of truthful body tells on the CPU's body */
  tell: number;
  /** seconds before contact at which a CPU shooter's hips start to show the target (never < 0.4) */
  tellLead: number;
  /** visible load of the CPU keeper before push-off, seconds (never < 0.16) */
  keeperLoad: number;
  feintRate: number; feintStrength: number;
  /** delay between something happening on your body and the CPU being able to use it (never < 0.18) */
  reaction: number;
  /** noise on what the CPU perceives, radians of body yaw */
  cueNoise: number;
  /** 1-sigma placement error of CPU shots, metres, before the shooter's own accuracy */
  shotSigma: number;
  /** ball speed range of CPU shots, m/s */
  speed: readonly [number, number];
  /** how much the CPU uses your past kicks and dives, 0..1 */
  memory: number;
  /** chance that a CPU shooter punishes a dive it saw before its own lock time */
  punish: number;
  /** chance that a CPU shooter falls for your fake step and picks the other side */
  bait: number;
  /** half width of your perfect release window, seconds */
  window: number;
  errorScale: number;
  /** how far your gloves may correct towards the ball, metres */
  handAssist: number;
  /** the same limit for the CPU keeper */
  cpuHands: number;
  /** how fast time runs in the last moments before you strike, 1 = real time */
  focus: number;
  /** When a CPU taker decides, the shortest warning its hips give, and how often a CPU keeper waits you out. Only set in duels, where time is slow for the keeper as well. */
  lock?: number; lead?: number; waits?: number;
}

export const DIFFICULTY_ORDER = ['beginner', 'amateur', 'pro', 'world', 'legend'] as const satisfies readonly Difficulty[];

const row = (tell: number, tellLead: number, keeperLoad: number, feintRate: number, feintStrength: number, reaction: number, cueNoise: number, shotSigma: number,
  speed: readonly [number, number], memory: number, punish: number, bait: number, window: number, errorScale: number, handAssist: number, cpuHands: number, focus: number): DifficultyConfig =>
  ({ tell, tellLead, keeperLoad, feintRate, feintStrength, reaction, cueNoise, shotSigma, speed, memory, punish, bait, window, errorScale, handAssist, cpuHands, focus });

export const DIFFICULTIES: Readonly<Record<Difficulty, DifficultyConfig>> = {
  beginner: row(1.35, 0.76, 0.36, 0.1, 0.45, 0.42, 0.14, 0.5, [14.5, 17], 0, 0, 0.75, 0.06, 0.55, 0.85, 0.08, 0.32),
  amateur: row(1.2, 0.66, 0.31, 0.3, 0.6, 0.35, 0.11, 0.42, [16.5, 19], 0.3, 0.25, 0.65, 0.052, 0.75, 0.76, 0.12, 0.34),
  pro: row(1.05, 0.57, 0.27, 0.5, 0.75, 0.29, 0.085, 0.34, [19.2, 22.8], 0.55, 0.55, 0.5, 0.044, 1, 0.6, 0.18, 0.35),
  world: row(0.92, 0.52, 0.23, 0.7, 0.88, 0.24, 0.065, 0.27, [21, 25], 0.8, 0.8, 0.38, 0.037, 1.15, 0.54, 0.24, 0.35),
  legend: row(0.84, 0.47, 0.19, 0.85, 1, 0.2, 0.05, 0.21, [22, 26.5], 1, 1, 0.28, 0.031, 1.3, 0.54, 0.31, 0.35),
};
