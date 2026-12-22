import type { DifficultyConfig } from '../core/difficulty';
import type { KickSim } from '../core/session';
import type { Difficulty, Role, RunUp, Technique } from '../core/types';
import type { Key } from '../i18n';

/** A staged kick for the tutorial or practice. */
export interface Scenario {
  human: Role | null; view: Role; shooter: string; keeper: string; difficulty: Difficulty; patch: Partial<DifficultyConfig>;
  scale: number; marks: 'shooter' | 'keeper' | null; gaze: boolean; ring: boolean; seeds?: readonly number[];
  /** the kick a CPU shooter must use, or the one offered to you */
  technique?: Technique; runUp?: RunUp;
  /** let the player choose kicks */
  choose?: boolean;
}
export interface TutorialStep extends Scenario { title: Key; body: Key; passed: ((s: KickSim) => boolean) | null }

const base = { shooter: 'aoi', keeper: 'mizuno', difficulty: 'beginner', gaze: false, ring: false, marks: null } as const;
const rightSide = (s: KickSim) => { const d = s.keeper.dive, end = s.result?.crossing?.x ?? s.result?.target.x ?? 0; return !!d && (Math.abs(end) < 0.9 ? d.dir === 0 : d.dir === Math.sign(end)); };
const goal = (s: KickSim) => s.result?.outcome === 'goal';

export const TUTORIAL: readonly TutorialStep[] = [
  { ...base, title: 't1', body: 't1b', human: null, view: 'keeper', patch: { feintRate: 0 }, scale: 0.42, marks: 'shooter', passed: null },
  { ...base, title: 't2', body: 't2b', human: null, view: 'keeper', shooter: 'okoro', patch: { feintRate: 5, feintStrength: 1 }, scale: 0.42, marks: 'shooter', gaze: true, passed: null },
  { ...base, title: 't3', body: 't3b', human: 'keeper', view: 'keeper', patch: { feintRate: 0 }, scale: 0.55, marks: 'shooter', passed: rightSide },
  { ...base, title: 't4', body: 't4b', human: 'keeper', view: 'keeper', patch: { feintRate: 0 }, scale: 0.8, passed: rightSide },
  { ...base, title: 't5', body: 't5b', human: 'shooter', view: 'shooter', patch: { feintRate: 0 }, scale: 0.65, ring: true, passed: (s) => Math.abs(s.result?.timingErrorMs ?? 999) < 90 },
  { ...base, title: 't6', body: 't6b', human: null, view: 'shooter', keeper: 'silva', patch: { feintRate: 5, feintStrength: 1, keeperLoad: 0.36 }, scale: 0.5, marks: 'keeper', passed: null },
  { ...base, title: 't7', body: 't7b', human: 'shooter', view: 'shooter', keeper: 'brandt', patch: { feintRate: 0, keeperLoad: 0.36 }, scale: 0.55, ring: true, marks: 'keeper', passed: goal },
  { ...base, title: 't9', body: 't9b', human: 'shooter', view: 'shooter', patch: { feintRate: 0 }, scale: 0.75, ring: true, choose: true, passed: (s) => s.technique !== 'inside' && !!s.result },
  { ...base, title: 't10', body: 't10b', human: 'keeper', view: 'keeper', shooter: 'nyberg', difficulty: 'pro', patch: { feintRate: 0, bait: 5, punish: 0 }, scale: 0.7, passed: (s) => s.reasons[0] === 'baited' || s.result?.decisions.some((d) => d.strategy === 'baited') === true },
  { ...base, title: 't8', body: 't8b', choose: true, human: 'shooter', view: 'shooter', difficulty: 'amateur', patch: {}, scale: 1, passed: goal },
];
