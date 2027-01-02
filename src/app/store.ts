import type { Dare } from '../core/arrival';
import type {AlbumBrowsing} from './album';
import type {PracticeReplayRate} from './replay';
import type { ReplayAngle } from '../render/cameras';
import { create } from 'zustand';
import type { ApiError } from '../core/account';
import type { Match } from '../core/duel/client';
import type { EmotePreset, EndReason, Reward, ServerMsg } from '../core/duel/protocol';
import type { ReasonCode } from '../core/session';
import type { FormId } from '../core/motion/forms';
import type { Difficulty, Foot, GameMode, KickRecord, Outcome, Role, Technique } from '../core/types';
import type { TargetZone } from '../core/targetDrill';
import type { TargetTour } from '../core/targetTour';
import type {BaitDrillVerdict} from '../core/baitDrill';
import type { ReadDrillResult } from '../core/readDrill';
import type { ReleaseGrade } from '../core/releaseReport';
import type { Key, Lang } from '../i18n';
import type { InputHub } from '../input/hub';
import { DEFAULTS, type Settings } from '../storage/db';
import type { Course } from './scenarios';
import type { PracticeProgress } from './practiceProgress';
import type { PracticeSessionSummary } from './practiceSummary';
import type {HeaderAim,HeaderResult,HeaderTimingHint,HeaderPace,HeaderGuardedReview,HeaderMode,CrossTechnique} from '../core/headerDrill';
import type {HeaderTargetRun} from '../core/headerTarget';
import type {GuardedCrossRun} from '../core/guardedCrossChallenge';

import type {FreeKickResult,FreeKickPosition} from '../core/freeKickDrill';
import type {FreeKickChallenge} from '../core/freeKickChallenge';

export interface FreeKickHud {mode:'free'|'challenge';challenge:FreeKickChallenge|null;freePosition:FreeKickPosition;position:FreeKickPosition;phase:'ready'|'runup'|'flight'|'result';time:number;armed:boolean;released:boolean;attempts:number;goals:number;result:FreeKickResult|null;replaying:boolean;replayPaused:boolean}
export type Screen = 'boot' | 'title' | 'road' | 'solo' | 'team' | 'shop' | 'lobby' | 'ranking' | 'setup' | 'practice' | 'practiceSummary' | 'headerPractice' | 'freeKickPractice' | 'play' | 'result' | 'stats' | 'settings' | 'profile' | 'error';
/** The teaching-pace and real-time free scores are independent session counters. */
export interface HeaderHud {guarded?:true;pace:HeaderPace;freePace:HeaderPace;phase:'ready'|'interrupted'|'cross'|'dive'|'contact'|'result';attempts:number;goals:number;fastAttempts:number;fastGoals:number;result:HeaderResult|null;timingHint:HeaderTimingHint|null;contactLeadMs:number|null;goalLane:HeaderAim|null;guardedReview?:HeaderGuardedReview|null;replaying:boolean;replayPaused:boolean;mode:HeaderMode;volleyAttempts?:number;volleyGoals?:number;challenge:HeaderTargetRun|null;guardedChallenge?:GuardedCrossRun;volleyChallenge?:GuardedCrossRun;/** corner kick drill: the chosen corner and finish, and whether the ball has left */corner?:{side:-1|1;finish:CrossTechnique;struck:boolean}}
export interface ReviewTimeline { start:number; end:number; current:number }
export interface Hud {
  mode: GameMode; role: Role; difficulty: Difficulty; opponent: string;
  /** Daily goalkeeper scoring credits all no-goal attempts, not only saves. */
  daily: boolean;
  survival?:boolean;
  practice?: PracticeProgress | null;
  practiceLimit?: 5|10|null;
  trialCard?:{id:string;level:number;preview?:true;maxPreview?:true}|null;
  /** Same-condition personal streak from fresh manual attempts only. */
  practiceRecord?: number | null;
  practiceRecordNew?: boolean;
  /** Practice-only speed ladder; next appears after three successes at this pace. */
  practicePace?: {current:number;next:.5|.75|1|null}|null;
  keeperPracticeZone?:TargetZone|null;
  /** Only present for a placement drill; null hit while the kick is live. */
  targetDrill?: {zone: TargetZone; hit: boolean | null} | null;
  targetTour?: TargetTour|null;
  tourRecord?: {best:number;eligible:boolean;newBest:boolean}|null;
  /** Only present during keeper direction-read practice. */
  readDrill?: { result: ReadDrillResult | null } | null;
  baitDrill?:{grade:BaitDrillVerdict|null}|null;
  /** Only present for a shooter timing drill; grade is null until a completed kick. */
  releaseDrill?: {grade:ReleaseGrade|null}|null;
  /** Offline one-pair-at-a-time pressure training. */
  suddenOnly?: boolean;
  /** kicks so far: true = good for that side */
  you: readonly boolean[]; cpu: readonly boolean[]; kick: number; total: number;
  hint: Key | null; stake: Key | null; intro: boolean;
  outcome: Outcome | null; success: boolean; reason: ReasonCode | null; speed: number | null; reaction: number | null; timing: number | null;
  replay: boolean; reviewPaused?: boolean; reviewLoop?:boolean; reviewHidden?: boolean; reviewMarks?: boolean; reviewAngle?: ReplayAngle; reviewRate?: PracticeReplayRate; reviewTimeline?: ReviewTimeline; reviewInfo?: {time:string;input:string;mine:string;opponent:string}; notice: Key | null;
  tutorial: { course: Course; step: number; done: boolean; watch: boolean; single?:true; readSide?: -1 | 0 | 1 } | null;
  /** the kick can still be chosen */
  choosing: boolean; technique: Technique; form: FormId;
  /** keys or a gamepad are used: kicks are picked from the list instead of being flicked */
  keys: boolean;
  /** Last actual gameplay input; tutorial instructions follow the active device. */
  device: InputHub['device'];
  /** the player in goal may fake a step */
  canFeint: boolean;
  /** first meeting with this opponent: show the card */
  card: boolean;
  /** cards of the two people in this kick; null in the older modes without a team */
  taker: string | null; goalie: string | null;
  /** foot of the taker, for the shape of the flicks */
  foot: Foot;
  /** the signature kick was used */
  signature: boolean;
  /** Active card's actual signature, not inferred from appearance in plain drills. */
  signatureTechnique?:Technique|null;
}
/** What the screens of an online match show. */
export interface Duel {
  phase: 'seeking' | 'versus' | 'playing' | 'failed' | 'over'; mode: 'ranked' | 'friend' | 'weekly'; code: string | null; why: ApiError | null; match: Match | null;
  away: boolean; broken: boolean; tableClosed?:boolean; /** when the absent one loses, on the clock of performance.now() */ awayBy?: number; brokenBy?: number;
  /** after the match: who wants another one */ again: Pick<Extract<ServerMsg, { k: 'again' }>, 'wants' | 'open' | 'why'> | null; result: { won: boolean; reason: EndReason; reward: Reward | null; weeklyScore?: number } | null;
}
/** A stamp on the screen; `at` sets the same one apart when it comes twice. */
export interface Stamp { i: number; at: number; preset?: EmotePreset }
export interface ReviewedKick extends KickRecord { reason: ReasonCode | null }
export interface MatchResult { /** the score of the challenge being answered */ dare?:number; rematchPrevious?:number; suddenOnly?: boolean; survival?: {score:number;best:number;newBest:boolean}; daily?: { day:number; best:number;archive?:true }; cupStage?: number; mode: GameMode; won: boolean | null; kicks: readonly ReviewedKick[]; you: readonly boolean[]; cpu: readonly boolean[] }

export const emptyHud: Hud = { mode: 'shooter', daily: false, role: 'shooter', difficulty: 'amateur', opponent: '', you: [], cpu: [], kick: 1, total: 10, hint: null, stake: null, intro: false, outcome: null, success: false, reason: null, speed: null, reaction: null, timing: null, replay: false, notice: null, tutorial: null, choosing: false, technique: 'inside', form: 'classic', keys: false, device: 'touch', canFeint: false, card: false, taker: null, goalie: null, foot: 'right', signature: false,signatureTechnique:null };

interface State {
  headerHud: HeaderHud|null;
  /** Recording-only cursor; never persisted or included in the judged result. */
  headerTimeline:ReviewTimeline|null;
  /** One-shot navigation back to the tested card and original lineup position. Never persisted. */
  teamReturn:{id:string;slot:number|null;album?:AlbumBrowsing}|null;
  shopReturn:string|null;
  bootFailure: 'engine' | 'graphics' | null;
  pauseReason:'controller'|'graphics'|null;
  graphicsLost:boolean;
  /** the challenge the game was opened with, until it is taken or closed */ dare: Dare | null;
  screen: Screen; statsRole:Role; tutorialPickerOpen:boolean; paused: boolean; lang: Lang; settings: Settings; persistent: boolean; setupMode: 'shootout' | 'shooter' | 'keeper'; opponent: string | null; hud: Hud; result: MatchResult | null; practiceSummary: PracticeSessionSummary | null; records: readonly KickRecord[]; canInstall: boolean; duel: Duel | null;
  /** latest stamp in the match being played: your own, then the opponent's */
  emotes: readonly [Stamp | null, Stamp | null];
  freeKickHud: FreeKickHud|null;
  freeKickTimeline:ReviewTimeline|null;
  set: (p: Partial<Omit<State, 'set' | 'patchHud'>>) => void;
  patchHud: (p: Partial<Hud>) => void;
}
export const useGame = create<State>()((set) => ({
  headerHud:null,teamReturn:null,shopReturn:null,bootFailure: null, pauseReason:null, graphicsLost:false, dare: null, screen: 'boot', statsRole:'shooter', tutorialPickerOpen:false, paused: false, lang: 'ja', settings: DEFAULTS, persistent: true, setupMode: 'shootout', opponent: null, hud: emptyHud, result: null, practiceSummary:null, records: [], canInstall: false, duel: null, emotes: [null, null],
  set: (p) => set(p), patchHud: (p) => set((s) => ({ hud: { ...s.hud, ...p } })),
  headerTimeline:null,
  freeKickHud:null,freeKickTimeline:null,
}));

