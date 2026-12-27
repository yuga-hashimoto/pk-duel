import { cardOf } from '../core/cards';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { RUN_UP_ORDER, TECHNIQUE_ORDER } from '../core/kick';
import { isTargetZone, type TargetZone } from '../core/targetDrill';
import type { Difficulty, Role, RunUp, Technique } from '../core/types';

export const RANDOM_PRACTICE_OPPONENT='random';
export type PracticeLength = 0 | 5 | 10;
export type PracticeSpeed = 0.5 | 0.75 | 1;
export interface PracticeSetup {
  role: Role;
  /** Zero is unlimited. */
  length: PracticeLength;
  speed: PracticeSpeed;
  marks: 'on' | 'off';
  feints: 'on' | 'off';
  technique: Technique | 'any';
  /** A fixed CPU run-up, when the drill offers that option. */
  runUp: RunUp | 'any' | 'mixed';
  /** Shooter objective: free goals, physical area/tour, or timing independent of goals. */
  targetZone: TargetZone | 'free' | 'tour' | 'timing';
  /** Keeper training can assess a save or a truthful pre-contact direction read. */
  keeperObjective: 'save' | 'read' | 'bait';
  difficulty: Difficulty;
  /** Opponent ids (or the explicit random choice), indexed by the human player role. */
  opponents: Readonly<Record<Role, string>>;
}
export const DEFAULT_PRACTICE: PracticeSetup = {
  role: 'keeper', length: 0, speed: 0.75, marks: 'on', feints: 'off', technique: 'any', runUp: 'any', targetZone: 'free', keeperObjective: 'save',
  difficulty: 'amateur', opponents: { shooter: 'mizuno', keeper: 'aoi' },
};

const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' ? v as Record<string, unknown> : {};
const oneOf = <T extends string | number>(v: unknown, all: readonly T[], fallback: T): T => all.includes(v as T) ? v as T : fallback;
const opponent = (value: unknown, role: Role, fallback: string): string => value===RANDOM_PRACTICE_OPPONENT?value:typeof value === 'string' && cardOf(value)?.kind === (role === 'shooter' ? 'keeper' : 'taker') ? value : fallback;

/** Missing preferences inherit the old match difficulty once. Later practices are independent. */
export function sanitizePractice(raw: unknown, difficultyFallback: Difficulty): PracticeSetup {
  const r = object(raw), ids = object(r.opponents), d = DEFAULT_PRACTICE;
  return {
    role: oneOf(r.role, ['shooter', 'keeper'], d.role),
    length: oneOf(r.length, [0, 5, 10], 0),
    speed: oneOf(r.speed, [0.5, 0.75, 1], d.speed),
    marks: oneOf(r.marks, ['on', 'off'], d.marks),
    feints: oneOf(r.feints, ['on', 'off'], d.feints),
    technique: oneOf(r.technique, ['any', ...TECHNIQUE_ORDER], d.technique),
    runUp: oneOf(r.runUp, ['any', 'mixed', ...RUN_UP_ORDER], d.runUp),
    targetZone: r.targetZone==='tour'||r.targetZone==='timing'||isTargetZone(r.targetZone) ? r.targetZone : d.targetZone,
    keeperObjective: oneOf(r.keeperObjective,['save','read','bait'],d.keeperObjective),
    difficulty: oneOf(r.difficulty, DIFFICULTY_ORDER, difficultyFallback),
    opponents: {
      shooter: opponent(ids.shooter, 'shooter', d.opponents.shooter),
      keeper: opponent(ids.keeper, 'keeper', d.opponents.keeper),
    },
  };
}


export type PracticePresets = readonly [PracticeSetup|null,PracticeSetup|null,PracticeSetup|null];
export const EMPTY_PRACTICE_PRESETS:PracticePresets=[null,null,null];

/** Three explicit local slots, independent of the automatically remembered last drill. */
export function sanitizePracticePresets(raw:unknown,difficultyFallback:Difficulty):PracticePresets {
  const list=Array.isArray(raw)?raw:[];
  const slot=(i:number)=>{
    const value=list[i] as unknown,r=object(value);
    return r.role==='shooter'||r.role==='keeper'?sanitizePractice(value,difficultyFallback):null;
  };
  return [slot(0),slot(1),slot(2)];
}


/** A last-started marker is only meaningful for an explicitly complete configuration,
 * not a legacy or repaired setting whose missing fields were filled with defaults. */
export function isExactPractice(raw:unknown,canonical:PracticeSetup):boolean{
  const r=object(raw),ids=object(r.opponents);
  const keys=['role','speed','marks','feints','technique','runUp','targetZone','keeperObjective','difficulty'] as const;
  return (r.length===canonical.length||(r.length===undefined&&canonical.length===0))&&keys.every(k=>r[k]===canonical[k])&&ids.shooter===canonical.opponents.shooter&&ids.keeper===canonical.opponents.keeper;
}
