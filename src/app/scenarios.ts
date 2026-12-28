import type {AlbumBrowsing} from './album';
import type { DifficultyConfig } from '../core/difficulty';
import type { KickSim,KickOptions } from '../core/session';
import type { Difficulty, Foot, Role, RunUp, Technique } from '../core/types';
import type { TargetZone } from '../core/targetDrill';
import type { Key } from '../i18n';
import { readSide } from '../core/readDrill';
export { readSide } from '../core/readDrill';

/** A staged kick for the tutorial or practice. */
export interface Scenario {
  human: Role | null; view: Role; shooter: string; keeper: string; difficulty: Difficulty; patch: Partial<DifficultyConfig>;
  scale: number; marks: 'shooter' | 'keeper' | null; gaze: boolean; seeds?: readonly number[];
  /** the kick a CPU shooter must use */
  technique?: Technique; runUp?: RunUp;
  /** Fixed approach for goalkeeper timing drills; unset keeps the opponent’s repertoire. */
  cpuRunUp?: RunUp;
  /** Vary the approach on fresh keeper practice attempts, retaining exact retries. */
  mixedRunUp?:true;
  /** let the player choose the run-up and show the flick guide */
  choose?: boolean;
  /** Intended world zone for an isolated goalkeeper reach drill. */
  keeperZone?:TargetZone;
  /** Optional fixed physical goal area for shooter placement practice. */
  targetZone?: TargetZone;
  /** Clear all six physical zones, advancing only after a successful goal. */
  targetTour?: boolean;
  /** Optional completed-kick budget for short manual sessions; never applies to a tour. */
  limit?:5|10;
  /** A five-kick offline card test using a frozen owned level, not a lineup swap. */
  trialCard?:{id:string;level:number;preview?:true;maxPreview?:true;slot?:number;origin?:'shop';album?:AlbumBrowsing};
  /** Result-launched practice keeps the original simulation conditions, but fresh kicks use a new seed. Never persisted. */
  replaySetup?:Omit<KickOptions,'world'|'seed'>;
  /** Return to the in-memory result and its other kicks after review practice. */
  returnToResult?:true;
  /** Return to the original practice summary after retrying a selected attempt. */
  returnToPracticeSummary?:true;
  /** A new eligible CPU opponent for each fresh attempt; not a fixed-record drill. */
  mixedOpponent?:true;
  /** Only the explicit manual setup screen opts into persistent fresh-attempt records. */
  manualRecord?: true;
  /** Exact foot of an explicitly reopened historical shooter drill. Never a global setting. */
  historicalFoot?:Foot;
  /** A scout-launched drill may return to the unchanged match setup. */
  returnToSetup?: true;
  /** A training drill launched from reports may return to its role tab. */
  returnToStats?: true;
  /** Count pre-contact direction reads independently of actual saves. */
  readDrill?: boolean;
  /** Guided CPU bait training, independently from saves. */
  baitDrill?:true;
  /** Count actual within-band shooter releases, regardless of goal or save. */
  releaseDrill?: boolean;
}
export interface TutorialStep extends Scenario { title: Key; body: Key; passed: ((s: KickSim) => boolean) | null; readDirection?: true }

const base = { shooter: 'aoi', keeper: 'mizuno', difficulty: 'beginner', gaze: false, marks: null } as const;
// Assess the choice encoded in the body, not scatter or an automatic block after contact.
const rightSide = (s: KickSim) => { const r = s.result; return !!r?.keeperTarget && readSide(r.target.x) === readSide(r.keeperTarget.x); };
const readPatch = { feintRate: 0, bait: 0, punish: 0 } as const;
const goal = (s: KickSim) => s.result?.outcome === 'goal';

/** The first visit: kick once, save once, and off to a match. */
const FIRST: readonly TutorialStep[] = [
  { ...base, title: 'first1', body: 'first1b', human: 'shooter', view: 'shooter', patch: { feintRate: 0 }, scale: 0.7, passed: (s) => s.result?.timingErrorMs != null && !s.reasons.includes('noRelease') },
  { ...base, title: 't3', body: 'first2b', human: 'keeper', view: 'keeper', patch: readPatch, scale: 0.55, marks: 'shooter', passed: rightSide, readDirection: true },
];
/** Everything there is to know, for whoever wants it. */
const FULL: readonly TutorialStep[] = [
  { ...base, title: 't1', body: 't1b', human: null, view: 'keeper', patch: { feintRate: 0 }, scale: 0.42, marks: 'shooter', passed: null },
  { ...base, title: 't2', body: 't2b', human: null, view: 'keeper', shooter: 'okoro', patch: { feintRate: 5, feintStrength: 1 }, scale: 0.42, marks: 'shooter', gaze: true, passed: null },
  { ...base, title: 't3', body: 'first2b', human: 'keeper', view: 'keeper', patch: readPatch, scale: 0.55, marks: 'shooter', passed: rightSide, readDirection: true },
  { ...base, title: 't4', body: 't4b', human: 'keeper', view: 'keeper', patch: readPatch, scale: 0.8, passed: rightSide, readDirection: true },
  { ...base, title: 't5', body: 't5b', human: 'shooter', view: 'shooter', patch: { feintRate: 0 }, scale: 0.7, passed: (s) => s.result?.timingErrorMs != null && !s.reasons.includes('noRelease') },
  { ...base, title: 't6', body: 't6b', human: null, view: 'shooter', keeper: 'silva', patch: { feintRate: 5, feintStrength: 1, keeperLoad: 0.36 }, scale: 0.5, marks: 'keeper', passed: null },
  { ...base, title: 't7', body: 't7b', human: 'shooter', view: 'shooter', keeper: 'brandt', patch: { feintRate: 0, keeperLoad: 0.36 }, scale: 0.6, marks: 'keeper', passed: goal },
  { ...base, title: 't9', body: 't9b', human: 'shooter', view: 'shooter', patch: { feintRate: 0 }, scale: 0.75, choose: true, passed: (s) => s.technique !== 'inside' && !!s.result },
  { ...base, title: 't10', body: 't10b', human: 'keeper', view: 'keeper', shooter: 'nyberg', difficulty: 'pro', patch: { feintRate: 0, bait: 5, punish: 0 }, scale: 0.7, passed: (s) => s.reasons[0] === 'baited' || s.result?.decisions.some((d) => d.strategy === 'baited') === true },
  { ...base, title: 't8', body: 't8b', choose: true, human: 'shooter', view: 'shooter', difficulty: 'amateur', patch: {}, scale: 1, passed: goal },
];
export type Course = 'first' | 'full';
export const COURSES: Readonly<Record<Course, readonly TutorialStep[]>> = { first: FIRST, full: FULL };
