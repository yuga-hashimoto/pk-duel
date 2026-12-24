import { clamp01, lerp } from '../mathx';
import type { KeeperCelebration, StanceName } from '../motion/keeperMotion';
import type { Celebration } from '../motion/shooterMotion';
import type { Technique } from '../types';

/** What a card is good at, 0-99. The same six slots for everybody, named differently for takers and keepers. */
export type Figures = readonly [number, number, number, number, number, number];
export const TAKER_FIGURES = ['pace', 'accuracy', 'curve', 'tricks', 'timing', 'nerve'] as const;
export const KEEPER_FIGURES = ['reflexes', 'spring', 'reach', 'hands', 'tricks', 'nerve'] as const;
export const MAX_LEVEL = 5;

/** How a person's kick turns out with this player. The defaults are the nameless player of the older modes. */
export interface ShooterSkill {
  accuracy: number;
  /** 0..1 how much of a flick that would just miss is brought back to the frame */
  steady: number;
  /** multiples of 2 m/s on top of the pace of the flick */
  shotPower: number;
  /** side spin relative to the technique's own */
  bend: number;
  /** 0..1 how convincing a fake look is */
  tricks: number;
  /** seconds added to the window in which a late flick stays clean */
  timing: number;
  /** 0..1 keeps the accuracy when the kick decides the match */
  nerve: number;
  signature: Technique | null;
  height: number; bounce: number; celebration: Celebration;
}
export interface KeeperSkill {
  /** seconds from the decision to the push-off */
  load: number;
  spring: number; reach: number;
  /** metres added to the hand correction */
  hands: number;
  /** 0..1 how convincing a fake step is */
  tricks: number;
  nerve: number;
  height: number; stance: StanceName; celebration: KeeperCelebration;
}
export const PLAIN_SHOOTER: ShooterSkill = { accuracy: 0.8, steady: 0, shotPower: 0.4, bend: 1, tricks: 0.8, timing: 0, nerve: 1, signature: null, height: 1, bounce: 0.45, celebration: 'jump' };
export const PLAIN_KEEPER: KeeperSkill = { load: 0.13, spring: 1.1, reach: 1, hands: 0, tricks: 0.95, nerve: 1, height: 1.03, stance: 'classic', celebration: 'fists' };

/** 0 at 50, 1 at 99. */
const q = (v: number) => clamp01((v - 50) / 49);
/** Every level adds one point to each figure. */
export const atLevel = (f: Figures, level: number): Figures => f.map((v) => Math.min(99, v + Math.max(1, Math.min(MAX_LEVEL, level)) - 1)) as unknown as Figures;
/** The two things a card is best at count most, so specialists are not punished. */
export function overall(f: Figures): number { const s = [...f].sort((a, b) => b - a); return Math.round((s[0]! * 1.5 + s[1]! * 1.4 + s[2]! * 1.2 + s[3]! + s[4]! * 0.8 + s[5]! * 0.6) / 6.5); }

export const shooterSkill = (f: Figures, body: Pick<ShooterSkill, 'signature' | 'height' | 'bounce' | 'celebration'>): ShooterSkill => ({
  ...body, shotPower: lerp(-0.2, 1.7, q(f[0])), accuracy: lerp(0.45, 1, q(f[1])), steady: lerp(0, 0.75, q(f[1])), bend: lerp(0.9, 1.3, q(f[2])), tricks: lerp(0.55, 1, q(f[3])), timing: lerp(-0.004, 0.014, q(f[4])), nerve: q(f[5]),
});
export const keeperSkill = (f: Figures, body: Pick<KeeperSkill, 'height' | 'stance' | 'celebration'>): KeeperSkill => ({
  ...body, load: lerp(0.155, 0.115, q(f[0])), spring: lerp(1.02, 1.17, q(f[1])), reach: lerp(0.98, 1.035, q(f[2])), hands: lerp(-0.08, 0.1, q(f[3])), tricks: lerp(0.65, 1, q(f[4])), nerve: q(f[5]),
});
