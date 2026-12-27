import type { ReleaseGrade } from './releaseReport';
/** Shared contracts. See docs/DESIGN.md. World metres, y up, goal line z=0, pitch +z, shooter's right = +x. */
export type Difficulty = 'beginner' | 'amateur' | 'pro' | 'world' | 'legend';
export type Role = 'shooter' | 'keeper';
export type GameMode = 'shooter' | 'keeper' | 'shootout' | 'practice' | 'tutorial' | 'duel';
export type Foot = 'right' | 'left';
/** How the ball is struck. Each has its own swing, spin, pace and accuracy. */
export type Technique = 'inside' | 'instep' | 'curl' | 'outside' | 'knuckle' | 'low' | 'panenka';
/** How the taker comes to the ball. */
export type RunUp = 'normal' | 'stop' | 'hop' | 'short' | 'long';
export type Outcome = 'goal' | 'saved' | 'post' | 'miss';

export interface Vec2 { x: number; y: number }
export interface Vec3 extends Vec2 { z: number }

/** 3 columns (x: -1 left of shooter, 0, +1) by 2 rows (low/high). */
export interface Zone { col: -1 | 0 | 1; row: 0 | 1 }

export interface ShooterCues {
  gazeYaw: number; shoulderYaw: number; hipYaw: number; plantFootYaw: number;
  approachAngle: number; trunkLean: number; backswing: number; stride: number;
  /** 0..1 the run-up is visibly being held back (stop or hop) */
  pause: number;
}

export interface KeeperCues {
  weightShift: number; hipDrop: number; pushLegLoad: number; shoulderLean: number;
  gazeYaw: number; armSpread: number; stepPhase: number; footTurn: number;
}

export type BoneName =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'clavicleL' | 'upperArmL' | 'foreArmL' | 'handL'
  | 'clavicleR' | 'upperArmR' | 'foreArmR' | 'handR'
  | 'thighL' | 'shinL' | 'footL' | 'toeL'
  | 'thighR' | 'shinR' | 'footR' | 'toeR';

/** Hips world position + every bone's local rotation as quaternion [x,y,z,w] relative to the rest pose. */
export interface Pose {
  root: [number, number, number];
  rot: Record<BoneName, [number, number, number, number]>;
  /** body height relative to the 1.83 m rig */
  scale: number;
}

export interface BallState { pos: Vec3; vel: Vec3; spin: Vec3; quat: [number, number, number, number] }

export interface KickCommand {
  aim: Vec2;            // intended point on the goal plane
  power: number;        // 0..1, >1 = overcharged
  timingError: number;  // seconds from the ideal moment; negative = decided early, which costs nothing but gives the keeper time
  technique: Technique;
  curl: number;         // -1..1
}

/** What the player asks for with one flick (or direction keys). */
export interface Shot { technique: Technique; aim: Vec2; power: number; curl: number }

export interface DecisionLog {
  by: Role; lockedAt: number; reactionDelay: number;
  /** newest observation time that influenced the decision; must be <= lockedAt - reactionDelay */
  newestObservation: number;
  target: Vec2; strategy: string;
}

export interface KickResult {
  outcome: Outcome;
  target: Vec2;           // intended
  crossing: Vec2 | null;  // where it reached the goal plane
  speed: number;          // m/s at contact
  keeperTarget: Vec2 | null; keeperCommitAt: number | null;
  shooterLockedAt: number;
  /** human reaction time in ms measured from the first truthful tell to the player's commit; null if not applicable */
  reactionMs: number | null;
  timingErrorMs: number | null;
  decisions: DecisionLog[];
  /** Tracked only for a human keeper facing a CPU; older records omit it. */
  keeperFeints?:{count:number;firstAt:number|null};
  /** missing in records from older versions */
  technique?: Technique; runUp?: RunUp;
  /** part of the keeper that touched the ball first */
  touch?: BoneName | null;
}

export interface KickRecord extends KickResult {
  id?: number; at: number; mode: GameMode; role: Role; difficulty: Difficulty;
  opponentId: string; success: boolean;
  /** Actual local card and level at kick start; older records intentionally omit this. */
  playerCard?:{id:string;level:number};
  /** Present on tracked CPU keeper kicks; null means no accepted commitment. */
  keeperBeforeContact?: boolean | null;
  /** Present on newly tracked shooter kicks; 'none' means no accepted release. */
  releaseGrade?: ReleaseGrade;
}
