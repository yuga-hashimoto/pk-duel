import type { CupProgress } from '../core/cup';
import { EMPTY_DAILY, sanitizeDailyBest, type DailyBest } from '../core/daily';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { TECHNIQUE_ORDER } from '../core/kick';
import { VENUES, type VenueId } from '../core/economy';
import { soloLength, type SoloLength } from '../core/soloSeries';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import type { Difficulty, GameMode, KickRecord, Technique } from '../core/types';
import { LANGS, type Lang } from '../i18n';
import { EMPTY_DAILY_HISTORY, sanitizeDailyHistory, type DailyHistory } from '../core/dailyHistory';
import { EMPTY_DAILY_STREAK, sanitizeDailyStreak, type DailyStreak } from '../core/dailyStreak';
import type { CameraShakePreference } from '../render/motionPreference';
import {sanitizeTutorialProgress,type TutorialProgress} from '../app/tutorialProgress';
import { sanitizeSurvivalBest } from '../core/survival';
import { FREE_KICK_CHALLENGE_KICKS } from '../core/freeKickChallenge';
import { GUARDED_CROSSES } from '../core/guardedCrossChallenge';
import { HEADER_TARGET_CROSSES } from '../core/headerTarget';
import { sanitizePracticeRecords, type PracticeRecords } from '../app/practiceRecord';
import { DEFAULT_PRACTICE, EMPTY_PRACTICE_PRESETS, sanitizePractice, sanitizePracticePresets, isExactPractice, type PracticeSetup, type PracticePresets } from './practiceSetup';

export interface Settings {
  daily: DailyBest;
  /** Best scores for the most recent seven JST calendar days. */
  dailyHistory: DailyHistory;
  /** Consecutive completed JST days, independent of score and rewards. */
  dailyStreak: DailyStreak;
  /** Best completed unranked goal streak at the fixed survival rules. */
  survivalBest: number;
  /** Separate no-goal streak, never compared to the scorer's streak. */
  survivalKeeperBest: number;
  /** Best completed five-cross header challenge; null means not yet completed. */
  headerTargetBest: number|null;
  /** Local bests from completed sets only; null means never completed. */
  freeKickBest: number|null;
  guardedCrossBest: number|null;
  volleyCrossBest: number|null;
  /** most goals of a completed five-corner set */
  cornerBest: number|null;
  cup: CupProgress; ballStyle: 'classic'|'ocean'|'sunset'; kitStyle: 'original'|'ice'|'ember';
  language: 'auto' | Lang; master: number; crowd: number; sfx: number;
  quality: 'auto' | 'low' | 'medium' | 'high'; foot: 'right' | 'left'; haptics: boolean; shake: CameraShakePreference;
  aid: 'auto' | 'on' | 'off'; sensitivity: number; replay: 'all' | 'highlights' | 'off'; difficulty: Difficulty; tutorialDone: boolean; tutorialProgress:TutorialProgress; soloLength: SoloLength;
  /** last chosen kick, offered again next time */
  technique: Technique;
  ambience: 'auto' | 'day' | 'dusk' | 'night' | 'rain';
  /** Last manually started practice, entirely separate from match preferences. */
  practice: PracticeSetup;
  /** Only true after an explicit manual drill start with a complete stored setup. */
  practiceStarted: boolean;
  practicePresets: PracticePresets;
  practiceRecords: PracticeRecords;
  /** where ranked matches are played, and so for how much */
  venue: VenueId;
}
export const DEFAULTS: Settings = { daily: EMPTY_DAILY, dailyHistory: EMPTY_DAILY_HISTORY, dailyStreak: EMPTY_DAILY_STREAK, survivalBest: 0, survivalKeeperBest:0, headerTargetBest:null, freeKickBest:null, guardedCrossBest:null, volleyCrossBest:null, cornerBest:null, cup: {stage:0,best:0,medals:0}, ballStyle:'classic', kitStyle:'original', language: 'auto', master: 0.8, crowd: 0.7, sfx: 0.9, quality: 'auto', foot: 'right', haptics: true, shake: 'auto', aid: 'auto', sensitivity: 1, replay: 'highlights', difficulty: 'amateur', tutorialDone: false,tutorialProgress:[], soloLength: 10, technique: 'inside', ambience: 'auto', venue: 'street', practice: DEFAULT_PRACTICE, practiceStarted:false, practicePresets: EMPTY_PRACTICE_PRESETS, practiceRecords: [] };

const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const setBest=(v:unknown,max:number):number|null=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=max?v:null;
/** Whatever was stored, the result is a complete, valid Settings object. */
export function sanitize(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, d = DEFAULTS;
  const c = (r.cup && typeof r.cup === 'object' ? r.cup : {}) as Record<string,unknown>;
  const difficulty = oneOf(r.difficulty, ['beginner', 'amateur', 'pro', 'world', 'legend'], d.difficulty);
  const daily = sanitizeDailyBest(r.daily), dailyHistory=sanitizeDailyHistory(r.dailyHistory,daily),practice=sanitizePractice(r.practice,difficulty);
  return {
    daily, dailyHistory, dailyStreak:sanitizeDailyStreak(r.dailyStreak,daily,dailyHistory), survivalBest: sanitizeSurvivalBest(r.survivalBest),survivalKeeperBest:sanitizeSurvivalBest(r.survivalKeeperBest),
    headerTargetBest:setBest(r.headerTargetBest,HEADER_TARGET_CROSSES),
    freeKickBest:setBest(r.freeKickBest,FREE_KICK_CHALLENGE_KICKS),guardedCrossBest:setBest(r.guardedCrossBest,GUARDED_CROSSES),volleyCrossBest:setBest(r.volleyCrossBest,GUARDED_CROSSES),cornerBest:setBest(r.cornerBest,GUARDED_CROSSES),
    practice,practiceStarted:r.practiceStarted===true&&isExactPractice(r.practice,practice),
    practicePresets: sanitizePracticePresets(r.practicePresets,difficulty),
    practiceRecords: sanitizePracticeRecords(r.practiceRecords),
    cup: {stage: Math.floor(num(c.stage,0,2,0)),best:Math.floor(num(c.best,0,3,0)),medals:Math.floor(num(c.medals,0,1e6,0))},
    ballStyle: oneOf(r.ballStyle,['classic','ocean','sunset'],d.ballStyle), kitStyle:oneOf(r.kitStyle,['original','ice','ember'],d.kitStyle),
    language: oneOf(r.language, ['auto', ...LANGS], d.language), master: num(r.master, 0, 1, d.master), crowd: num(r.crowd, 0, 1, d.crowd), sfx: num(r.sfx, 0, 1, d.sfx),
    quality: oneOf(r.quality, ['auto', 'low', 'medium', 'high'], d.quality), foot: oneOf(r.foot, ['right', 'left'], d.foot), haptics: bool(r.haptics, d.haptics), shake: typeof r.shake === 'boolean' ? r.shake : d.shake,
    aid: oneOf(r.aid, ['auto', 'on', 'off'], d.aid), sensitivity: num(r.sensitivity, 0.5, 2, d.sensitivity), replay: oneOf(r.replay, ['all', 'highlights', 'off'], d.replay),
    difficulty, tutorialDone: bool(r.tutorialDone, d.tutorialDone),tutorialProgress:sanitizeTutorialProgress(r.tutorialProgress), soloLength: soloLength(r.soloLength),
    technique: oneOf(r.technique, TECHNIQUE_ORDER, d.technique), ambience: oneOf(r.ambience, ['auto', 'day', 'dusk', 'night', 'rain'], d.ambience), venue: oneOf(r.venue, VENUES.map((v) => v.id), d.venue),
  };
}
const recordModes:readonly GameMode[]=['shooter','keeper','shootout','practice','tutorial','duel'];
const point = (v: unknown): boolean => !!v && typeof v === 'object' && Number.isFinite((v as { x: number }).x) && Number.isFinite((v as { y: number }).y);
export const validKick = (v: unknown): v is KickRecord => {
  const k = v as KickRecord;
  return !!k && typeof k === 'object' && (k.role === 'shooter' || k.role === 'keeper') && typeof k.success === 'boolean' && ['goal', 'saved', 'post', 'miss'].includes(k.outcome) && point(k.target) && (k.crossing === null || point(k.crossing)) && Number.isFinite(k.at) && DIFFICULTY_ORDER.includes(k.difficulty) && recordModes.includes(k.mode)
    && ((k.mode!=='shooter'&&k.mode!=='keeper')||k.mode===k.role);
};

interface Schema extends DBSchema { kicks: { key: number; value: KickRecord }; kv: { key: string; value: unknown } }

/** IndexedDB with an in-memory fallback, so private browsing or a broken database never stops the game. */
export class Storage {
  private db: IDBPDatabase<Schema> | null = null;
  private clearing: Promise<boolean> | null = null;
  private kicks: KickRecord[] = []; private kv = new Map<string, unknown>();
  private readonly writes = new Set<Promise<boolean>>(); private writeFailed = false;
  onDurabilityLost:(()=>void)|null=null;
  static async open(name = 'pk-duel'): Promise<Storage> {
    const s = new Storage();
    try { s.db = await openDB<Schema>(name, 1, { upgrade: (d) => { d.createObjectStore('kicks', { autoIncrement: true }); d.createObjectStore('kv'); } }); s.kicks = (await s.db.getAll('kicks')).filter(validKick); } catch { s.db = null; }
    return s;
  }
  get persistent(): boolean { return this.db !== null; }
  /** An open connection is not proof that the current session was saved. */
  get durable():boolean{return this.persistent&&!this.writeFailed;}
  all(): readonly KickRecord[] { return this.kicks; }
  /** Remember failed writes so an optional reload cannot discard a memory-only change. */
  private persist(write: (d: IDBPDatabase<Schema>) => Promise<unknown>): Promise<boolean> {
    if (!this.db) return Promise.resolve(false);
    const failed = () => { if(!this.writeFailed){this.writeFailed=true;this.onDurabilityLost?.();}return false; };
    let job: Promise<boolean>;
    try { job = write(this.db).then(() => true, failed); } catch { return Promise.resolve(failed()); }
    this.writes.add(job); void job.then(() => this.writes.delete(job)); return job;
  }
  async addKick(k: KickRecord): Promise<void> { this.kicks = [...this.kicks, k]; await this.persist(d => d.add('kicks', k)); }
  async loadSettings(): Promise<Settings> { return sanitize(await this.load('settings')); }
  async saveSettings(s: Settings): Promise<void> { this.kv.set('settings', s); await this.persist(d => d.put('kv', { ...s }, 'settings')); }
  /** Only used for a deliberate restart in settings, never during play. */
  async flushForRestart(s: Settings): Promise<boolean> {
    if (!this.db || this.writeFailed) return false;
    await this.saveSettings(s);
    await Promise.all([...this.writes]);
    return !this.writeFailed && this.writes.size === 0;
  }
  /** Account and team (see app/club.ts). */
  async load(key: string): Promise<unknown> {
    // In-session writes are newer than any existing persisted value, even if
    // IndexedDB rejected the latest write or has not finished it yet.
    if(this.kv.has(key))return this.kv.get(key);
    try { return await this.db?.get('kv', key); } catch { return undefined; }
  }
  async save(key: string, v: unknown): Promise<void> { this.kv.set(key, v); await this.persist(d => d.put('kv', v, key)); }
  clearKicks(): Promise<boolean> {
    if (this.clearing) return this.clearing;
    if (!this.db) { this.kicks = []; return Promise.resolve(true); }
    const cut = this.kicks.length;
    const job = this.persist(d => d.clear('kicks')).then(ok => {
      if (ok) this.kicks = this.kicks.slice(cut);
      return ok;
    });
    this.clearing = job;
    void job.then(() => { this.clearing = null; });
    return job;
  }
  close(): void { this.db?.close(); }
}

