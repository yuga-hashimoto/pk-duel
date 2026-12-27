import { clamp01, lerp } from '../mathx';
import type { KeeperCelebration, StanceName } from '../motion/keeperMotion';
import type { Celebration } from '../motion/shooterMotion';
import type { Technique } from '../types';
import type { FormId } from '../motion/forms';

/** What a card is good at, 50-99 as printed, more with training. The same six slots for everybody, named differently for takers and keepers. */
export type Figures = readonly [number, number, number, number, number, number];
export const TAKER_FIGURES = ['pace', 'accuracy', 'curve', 'tricks', 'timing', 'nerve'] as const;
export const KEEPER_FIGURES = ['reflexes', 'spring', 'reach', 'hands', 'tricks', 'nerve'] as const;
export const MAX_LEVEL = 10;
/** Points every level adds to each figure. A printed card ends at 99; a trained one goes beyond. */
export const PER_LEVEL = 2;
export const MAX_FIGURE = 99 + PER_LEVEL * (MAX_LEVEL - 1);

/** How a person's kick turns out with this player. The defaults are the nameless player of the older modes. */
export interface ShooterSkill {
  accuracy: number;
  /** 0..1 how much of a flick that would just miss is brought back to the frame */
  steady: number;
  /** multiples of 2 m/s on top of the pace of the flick */
  shotPower: number;
  /** side spin relative to the technique's own */
  bend: number;
  /** 0..1 how much a hard curl takes from the reach of a person's hands */
  swerve: number;
  /** 0..1 how convincing a fake look is */
  tricks: number;
  /** seconds added to the window in which a late flick stays clean */
  timing: number;
  /** 0..1 keeps the accuracy when the kick decides the match */
  nerve: number;
  signature: Technique | null;
  height: number; bounce: number; celebration: Celebration;
  /** the card's way of running up and kicking, and how big it makes its movements */
  form: FormId; flair?: number;
}
export interface KeeperSkill {
  /** seconds from the decision to the push-off */
  load: number;
  /** how much faster than usual the body gets to the ball */
  spring: number;
  /** metres the hands get further in a full dive */
  reach: number;
  /** metres added to the hand correction everywhere */
  hands: number;
  /** 0..1 how convincing a fake step is */
  tricks: number;
  nerve: number;
  height: number; stance: StanceName; celebration: KeeperCelebration;
}
export const PLAIN_SHOOTER: ShooterSkill = { accuracy: 0.8, steady: 0, shotPower: 0.4, bend: 1, swerve: 0, tricks: 0.8, timing: 0, nerve: 1, signature: null, form: 'classic', height: 1, bounce: 0.45, celebration: 'jump' };
export const PLAIN_KEEPER: KeeperSkill = { load: 0.13, spring: 1, reach: 0, hands: 0, tricks: 0.95, nerve: 1, height: 1.03, stance: 'classic', celebration: 'fists' };

/** seconds from the decision to the push-off, at 50 and at 99 */
export const LOAD = { slow: 0.165, quick: 0.11 } as const;
/** 0 at 50, 1 at 99, and on from there. */
const q = (v: number) => Math.max(0, (v - 50) / 49);
export const atLevel = (f: Figures, level: number): Figures => f.map((v) => v + PER_LEVEL * (Math.max(1, Math.min(MAX_LEVEL, level)) - 1)) as unknown as Figures;
/** The two things a card is best at count most, so specialists are not punished. */
export function overall(f: Figures): number { const s = [...f].sort((a, b) => b - a); return Math.round((s[0]! * 1.5 + s[1]! * 1.4 + s[2]! * 1.2 + s[3]! + s[4]! * 0.8 + s[5]! * 0.6) / 6.5); }

/** Every figure has to show on the pitch: `edge.test.ts` measures what they are worth together. */
export const shooterSkill = (f: Figures, body: Pick<ShooterSkill, 'signature' | 'height' | 'bounce' | 'celebration' | 'form' | 'flair'>): ShooterSkill => ({
  ...body, shotPower: lerp(-0.3, 1.5, q(f[0])), accuracy: lerp(0.45, 1, q(f[1])), steady: clamp01(lerp(0, 0.75, q(f[1]))), bend: lerp(0.9, 1.3, q(f[2])), swerve: clamp01(lerp(0, 0.25, q(f[2]))), tricks: clamp01(lerp(0.55, 1, q(f[3]))), timing: lerp(-0.004, 0.014, q(f[4])), nerve: clamp01(q(f[5])),
});
export const keeperSkill = (f: Figures, body: Pick<KeeperSkill, 'height' | 'stance' | 'celebration'>): KeeperSkill => ({
  ...body, load: lerp(LOAD.slow, LOAD.quick, q(f[0])), spring: lerp(0.92, 1.12, q(f[1])), reach: lerp(-0.05, 0.08, q(f[2])), hands: lerp(-0.06, 0.07, q(f[3])), tricks: clamp01(lerp(0.65, 1, q(f[4]))), nerve: clamp01(q(f[5])),
});
