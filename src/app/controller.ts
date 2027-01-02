import {beginFreeKickChallenge,nextFreeKickPosition,recordFreeKickChallenge,FREE_KICK_CHALLENGE_KICKS} from '../core/freeKickChallenge';
import {beginGuardedCrossChallenge,nextGuardedCross,recordGuardedCross,GUARDED_CROSSES} from '../core/guardedCrossChallenge';
import {FreeKickReplay} from './freeKickReplay';
import {FreeKickDrill,FREE_KICK_POSITIONS,freeKickAimTarget,type FreeKickPosition,type FreeKickSelection} from '../core/freeKickDrill';
import {createFreeKickWall} from '../render/freeKickWall';
import {createFreeKickAim} from '../render/freeKickAim';
import type {AlbumBrowsing} from './album';
import {tutorialProgressAfter} from './tutorialProgress';
import { GameplayFrameMeter } from '../render/frameMeter';
import type { GameAudio } from '../audio/audio';
import {alternateCardTrial,cardTrialScenario,trialSkill} from './cardTrial';
import { createPracticeSummary,beginSetComparison,observeSetComparison,retryPracticeScenario,type PracticeSessionSummary,type SetComparison,type SetReference } from './practiceSummary';
import { cuesFor, gladFor } from '../audio/cues';
import {HeaderDrill,HEADER_PRACTICE_PACE,isVolleyMode,isGuardedSet,headerPaceFor,type CrossTechnique,type HeaderAim,type HeaderPace,type HeaderMode,type HeaderServe} from '../core/headerDrill';
import {beginCornerChallenge,cornerFeed} from '../core/cornerChallenge';
import {CornerStage} from './cornerStage';
import {HeaderReplayBuffer,HEADER_REPLAY_RATE} from './headerReplay';
import {beginHeaderTarget,gradeHeaderTarget,recordHeaderTarget,HEADER_TARGET_CROSSES} from '../core/headerTarget';
import { BALL_R, DT, LAST_RELEASE, SPOT_Z } from '../core/constants';
import { TECHNIQUE_ORDER } from '../core/kick';
import { DIFFICULTIES, type DifficultyConfig } from '../core/difficulty';
import { replayHasTime } from '../core/decisionReview';
import { createShootout, createSuddenDeath, isSuddenDeath, KICKS_EACH, kicksOf, nextTeam, recordKick, stakes, winnerOf, type Shootout } from '../core/match';
import { clamp01, lerp, smooth } from '../core/mathx';
import { canGesture, reactionPose } from '../core/motion/reactionMotion';
import { cpuAnswer, cpuMood, stepGesture, type Gesture } from '../core/reactions';
import { copyPose, createPose, lerpPose } from '../core/pose';
import { cardOf, goalieProfile, goalieSkill, membersOf, takerProfile, takerSkill, type KeeperCard, type TakerCard, type Squad, type Owned } from '../core/cards';
import type { KeeperSkill, ShooterSkill } from '../core/cards/skills';
import type { ApiError } from '../core/account';
import { takerAt, validEmote, type EmotePreset, type ServerMsg } from '../core/duel/protocol';
import { paceAt } from '../core/duel/timeline';
import { affordable, dayOf } from '../core/economy';
import { DAILY_KICKS, dailyChallenge, dailyBestAfter, dailySuccess, isDailyArchiveDay } from '../core/daily';
import { dailyHistoryAfter } from '../core/dailyHistory';
import { dailyStreakAfter } from '../core/dailyStreak';
import { survivalBestAfter, survivalFinished, survivalScore, survivalSuccess } from '../core/survival';
import { cpuPool, standIn } from '../core/cpu';
import { flairOf } from '../core/motion/forms';
import { PLAIN_SHOOTER } from '../core/cards/skills';
import { clubOf, KEEPERS, SHOOTERS, type KeeperProfile, type ShooterProfile } from '../core/roster';
import { idleInput, KickSim, type Input } from '../core/session';
import { habits, habitsForDifficulty } from '../core/stats';
import { switchSoloConfig, soloLength, soloRematch, type SoloRematch, type SoloLength } from '../core/soloSeries';
import type { BallState, Difficulty, KickRecord, Outcome, Role, Technique, Vec3 } from '../core/types';
import type { PkWorld } from '../core/world';
import { translate, type Key } from '../i18n';
import type { Asked, InputHub } from '../input/hub';
import { FINAL_FROM, Intent } from '../input/intent';
import { pickAmbience } from '../render/ambience';
import { cameraShakeEnabled, reducedMotionQuery } from '../render/motionPreference';
import type { CharacterSpec } from '../render/character';
import { fit,followShot, heroShot, keeperShot, showShot, menuShot, nextReplayAngle, replayShot, shooterShot, type ReplayAngle, type Shot } from '../render/cameras';
import type { GameView, Marker } from '../render/gameView';
import type { Settings, Storage } from '../storage/db';
import { useClub, type Club } from './club';
import { DuelLink, type LinkState, type Seek } from './duelLink';
import {duelRematchState,duelTableAvailable} from './duelAvailability';
import type { Aim, HudCanvas } from './hudCanvas';
import { copyReplayStill } from './replayStill';
import { advancePracticeReplay, copyBall, interpolateReplayBall, lerpVec, nextPracticeReplayRate, replayShowsMarks, replayNetPath, ReplayBuffer, type PracticeReplayRate } from './replay';
import { mixedPracticeOpponent,shooterForKeeperZone,mixedPracticeRunUp,practiceFoot,practiceTechnique } from './practiceScenario';
import { COURSES, readSide, type Course, type Scenario } from './scenarios';
import { keyForPractice, keyForTour, practiceBest, practiceRecordAttempt, beginTourLap, trackTourKick, recordTourBest, type TourLap } from './practiceRecord';
import { emptyPractice, practiceAttempt, paceAttempt, nextPracticeSpeed, practicePaceStreak, appendPracticeResult, practiceFailure, practiceKickTechnique,runUpAttempt,opponentAttempt,capturePracticeSetup, type OpponentProgress, type RunUpProgress, type PracticeResult, type PaceProgress, type PracticeProgress } from './practiceProgress';
import { targetHit } from '../core/targetDrill';
import { beginTargetTour,nextTargetTour,recordTargetTour,targetTourDone,targetTourZone,type TargetTour } from '../core/targetTour';
import {baitDrillVerdict} from '../core/baitDrill';
import { readDrillVerdict } from '../core/readDrill';
import { gradeRelease } from '../core/releaseReport';
import { useGame, type Duel, type ReviewedKick, type Stamp, type Hud, type Screen,type MatchResult,type FreeKickHud } from './store';

import { CUP, cupResult } from '../core/cup';
import type { KickOptions } from '../core/session';

export interface MatchConfig { mode: 'shootout' | 'shooter' | 'keeper'; difficulty: Difficulty; opponent: string | null; cup?: number; daily?: number; dailyArchive?:true; /** score to beat from a challenge link: shown, never saved or rewarded */ dare?: number; soloLength?: SoloLength; survival?: boolean; suddenOnly?: boolean }
type Stage = 'menu' | 'intro' | 'live' | 'after' | 'replay' | 'show';
type Flow = { kind: 'match'; cfg: MatchConfig; shootout: Shootout | null; kicks: ReviewedKick[]; setups: KickOptions[]; rematch?:SoloRematch;playerCard?:{id:string;level:number}; playerLineup:{squad:Squad;owned:Owned}; keepers: readonly string[]; takers: readonly string[] } | { kind: 'tutorial'; course: Course; step: number; single?:true; retry?: KickOptions } | { kind: 'practice'; s: Scenario; chosenTechnique?:Technique; progress: PracticeProgress; byPace:readonly PaceProgress[]; byRunUp:readonly RunUpProgress[]; byOpponent:readonly OpponentProgress[]; recentResults:readonly PracticeResult[]; paceStreak: number; recordImproved:boolean; tour:TargetTour|null; recordKey:string|null; previousRecordKey:string|null; recordStreak:number; tourLap:TourLap|null;setTrack?:SetComparison|null;priorSet?:SetReference } | { kind: 'duel'; link: DuelLink; judged: number; corrections: number; n: number } | null;

/** s: between two stamps, before the CPU answers, and after a result before a body is free again */
const STAMP_GAP = 1.2, ANSWER = 1.1, SETTLE = 0.6;
const SERIES = 10, INTRO = 0.8, CARD = 1.9, AFTER = 2.1, REPLAY_SPEED = 0.36, MAX_STEPS = 16;
/** The last moments before the strike are shown slowly, so there is time to watch the keeper and answer. */
const FOCUS_FROM = FINAL_FROM, FOCUS_FULL = -0.55, STRONG_FOCUS = 0.28;
/** After this moment a fake step would only be in the way of the dive. */
const FEINT_UNTIL = -0.3;
/** A save or a hit on the frame is shown slowly for this long, seconds, at this pace. Never in a duel: its clock belongs to both. */
const IMPACT = 0.2, IMPACT_PACE = 0.22;
/** A ball that came off the keeper or the frame is watched until it is this slow (m/s), at most so long after the verdict. Online the server starts the next kick, so there is less time. */
const DEAD = 1.5, CLOSE_UP = 0.95, WATCH = 2.8, WATCH_DUEL = 1.7;
/** A replay shows a rebound for this long after the touch, and picks up to this pace once the touch is over. */
const REBOUND = 2, REBOUND_PACE = 0.9;
/** The recording ends here (seconds after the strike), so that a long wait cannot push the strike out of the replay. */
const TAPE = 4.2;
/** Decorative scenes behind menus need not submit the full live-game frame rate. */
const MENU_DRAW_INTERVAL=1/30;
/** ms: how long the hint says that a swipe came too early; and before a lost request for the run-up is repeated */
const SAY = 1300, ASK_AGAIN = 700;
/** seconds after the strike in which a swipe that was held up on its way still counts, online */
const STILL = 0.06;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** Runs the game: fixed-step simulation, cameras, sound, replays and match flow. No React in here. */
export class GameController {
  sim: KickSim | null = null;
  private readonly reducedMotion = reducedMotionQuery();
  private readonly frameMeter=new GameplayFrameMeter();
  get gameplayPerformance(){return this.frameMeter.report();}
  interruptFrameMeasurement():void {this.frameMeter.interrupt();}
  private get shakeEnabled(): boolean { return cameraShakeEnabled(useGame.getState().settings.shake, this.reducedMotion?.matches ?? false); }
  private stage: Stage = 'menu'; private stageT = 0; private restedMenu: Screen | null = null; private restedShake: boolean | null = null;
  private menuDrawScreen:Screen|null=null; private menuDrawDt=0; private menuDrawReal=0; private menuDrawCredit=0; private flow: Flow = null; private reviewedPracticeSummary:PracticeSessionSummary|null=null; private reviewedMatch:{flow:Extract<Flow,{kind:'match'}>;result:MatchResult}|null=null; private scenario: Scenario | null = null;
  private acc = 0; private last = 0; private raf = 0; private scale = 1; private pace = 1; private focused = false; private time = 0; private seed = (Date.now() ^ 0x5bd1e995) >>> 0;
  private readonly prevS = createPose(); private readonly prevK = createPose(); private readonly outS = createPose(); private readonly outK = createPose();
  private readonly ball: BallState = { pos: vec(), vel: vec(), spin: vec(), quat: [0, 0, 0, 1] }; private readonly prevBall = vec();
  private practiceOptions: KickOptions | null = null; private retryPractice = false; private reviewPaused = false; private reviewLoop=false; private reviewRate:PracticeReplayRate=.5; private reviewAngle: ReplayAngle = 'strike'; private restedReview:{at:number;angle:ReplayAngle;shake:boolean;marks:boolean}|null=null;
  private readonly buffer = new ReplayBuffer(); private odd = false; private replayT = 0; private replayEffectsDirty=false; private angle: ReplayAngle = 'strike';
  private readonly S = vec(); private readonly K = vec();
  private metId = ''; private introFor = INTRO;
  /** the picture catches up with a corrected simulation over a few frames */
  private readonly wasS = createPose(); private readonly wasK = createPose(); private merge = 1;
  /** online: how far the server's ball is from ours, and how much of that is shown */
  private lead: { off: Vec3; at: Vec3 | null; w: number } | null = null;
  /** when the ball came off the keeper or the frame (time of the kick), how far the camera has turned after it, and when the close-up takes over (time of the aftermath) */
  private looseAt: number | null = null; private follow = 0; private cut = Infinity;
  private showing: string | null = null; private showingMax=false;
  private readonly intent = new Intent(); private impact = 0; private asked: number | null = null;
  private specKey = ''; private frozenAt: number | null = null; private heart = 0;
  private seekRequest:object|null=null;
  /** what each side is acting out (your own, then the opponent's), and what the CPU is about to send */
  private readonly gestures: [Gesture | null, Gesture | null] = [null, null]; private reply: { i: number; due: number } | null = null; private stamped = -Infinity; private quickReply: ReturnType<typeof setTimeout>|null = null; private readonly acted = createPose();

  constructor(readonly view: GameView, private readonly audio: GameAudio, private readonly storage: Storage, readonly hub: InputHub, private readonly hud: HudCanvas, private readonly world: PkWorld, readonly club: Club, readonly qualityAtBoot: Settings['quality'] = useGame.getState().settings.quality) {
    hub.onSkip = () => this.skip();
    hub.onGamepadLost=()=>{if(this.stage==='live'&&this.flow?.kind!=='duel'&&!useGame.getState().paused)this.pause('controller');};
    hub.menuOwnsSkip=()=>{const {screen,hud:h}=useGame.getState();return screen==='play'&&h.outcome!==null&&(h.mode==='practice'||(h.mode==='tutorial'&&!!h.tutorial&&!h.tutorial.watch&&!h.replay));};
    hub.onPause = () => { const s = useGame.getState(); if (s.screen === 'play' && !document.querySelector('dialog[open]')) { if (s.paused) this.resume(); else this.pause(); } };
    hub.onKick = (i, step) => { const h = useGame.getState().hud, n = TECHNIQUE_ORDER.length; this.choose(TECHNIQUE_ORDER[i ?? (TECHNIQUE_ORDER.indexOf(h.technique) + step + n) % n]!); };
    hub.sight = () => ({ ball: view.project(0, BALL_R, SPOT_Z, { x: 0, y: 0 }), goal: (p) => view.onGoal(p) });
    this.demo();
  }


  private freeKickDrill:FreeKickDrill|null=null;
  private freeKickWall:ReturnType<typeof createFreeKickWall>|null=null;
  private freeKickAim:ReturnType<typeof createFreeKickAim>|null=null;
  private freeKickAcc=0;
  private freeKickDirty=false;
  private freeKickTape:FreeKickReplay|null=null;
  private freeKickPlayback:number|null=null;
  private freeKickReplayDirty=false;
  private readonly freeKickVisibility=()=>{if(document.hidden)this.interruptFreeKickPractice();};
  startFreeKickPractice():void{
    const g=useGame.getState();if(g.screen!=='solo'||g.duel||g.graphicsLost)return;
    this.disposeFreeKick();this.flow=null;this.stage='menu';this.freeKickDrill=new FreeKickDrill();this.freeKickTape=new FreeKickReplay();
    this.freeKickWall=createFreeKickWall(this.freeKickDrill.setup.wall);this.freeKickAim=createFreeKickAim();this.view.scene.add(this.freeKickWall.root,this.freeKickAim.root);
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',this.freeKickVisibility);
    const squad=useClub.getState().profile.squad;
    this.dressed(takerProfile(squad.takers[0]!),goalieProfile(squad.keeper),'shooter');
    this.hub.reset('none');this.hub.enabled=false;this.view.only(null);this.view.own.show=0;
    this.view.clearMarks();this.view.clearShake();this.view.resetBall();this.view.cheer(null);this.hud.clear();
    this.audio.setSlow(false);this.audio.calm();this.audio.sing(0);this.audio.setTension(.12);
    this.freeKickDirty=true;
    g.set({screen:'freeKickPractice',freeKickHud:{mode:'free',challenge:null,freePosition:'center',position:'center',phase:'ready',time:this.freeKickDrill.time,armed:false,released:false,attempts:0,goals:0,result:null,replaying:false,replayPaused:false},freeKickTimeline:null,paused:false,pauseReason:null});
  }
  /** Position switching replaces the real collision world and rendering wall.
   * It is allowed only between attempts; a recording belongs to its original
   * position and must never be replayed against a different wall. */
  selectFreeKickMode(mode:'free'|'challenge'):void{
    const g=useGame.getState(),h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||g.graphicsLost||!h||!this.freeKickDrill||h.replaying||h.mode===mode||!['ready','result'].includes(h.phase))return;
    if(mode==='free'){this.replaceFreeKickSpot(h.freePosition,{...h,mode});return;}
    const challenge=h.challenge??beginFreeKickChallenge(()=>this.rand());
    const position=nextFreeKickPosition(challenge)??challenge.positions.at(-1)!;
    this.replaceFreeKickSpot(position,{...h,mode,challenge});
  }
  /** Prepare the next visible, committed spot before the player aims; keep
   * the last result and replay until they explicitly advance. */
  advanceFreeKickChallenge():void{
    const g=useGame.getState(),h=g.freeKickHud,run=h?.challenge;
    if(g.screen!=='freeKickPractice'||g.graphicsLost||!h||!run||!this.freeKickDrill||h.replaying||h.mode!=='challenge')return;
    const complete=run.attempts>=FREE_KICK_CHALLENGE_KICKS;
    if(h.phase!=='result'&&!(complete&&h.phase==='ready'))return;
    const challenge=complete?beginFreeKickChallenge(()=>this.rand()):run;
    const position=nextFreeKickPosition(challenge);if(position)this.replaceFreeKickSpot(position,{...h,challenge});
  }
  selectFreeKickPosition(position:FreeKickPosition):void{
    const g=useGame.getState(),h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||g.graphicsLost||!h||!this.freeKickDrill||h.replaying||h.mode!=='free'||!['ready','result'].includes(h.phase)||h.position===position||!Object.hasOwn(FREE_KICK_POSITIONS,position))return;
    this.replaceFreeKickSpot(position,{...h,freePosition:position});
  }
  private replaceFreeKickSpot(position:FreeKickPosition,h:FreeKickHud):void{
    const g=useGame.getState(),d=this.freeKickDrill;if(!d)return;
    const next=new FreeKickDrill(position),wall=createFreeKickWall(next.setup.wall);
    this.freeKickWall?.dispose();d.dispose();
    this.freeKickDrill=next;this.freeKickWall=wall;this.view.scene.add(wall.root);
    this.freeKickTape?.clear();this.freeKickPlayback=null;this.freeKickReplayDirty=false;
    this.freeKickAcc=0;this.freeKickDirty=true;this.view.resetBall();this.view.cheer(null);
    g.set({freeKickHud:{...h,position,phase:'ready',time:next.time,armed:false,released:false,result:null},freeKickTimeline:null});
  }
  private freeKickCamera(d:FreeKickDrill,aiming=false){
    const {yaw,distance}=d.setup,cs=Math.cos(yaw),sn=Math.sin(yaw),z=distance+11;
    // Landscape's shorter play area must frame the ball above the timing
    // controls. The narrow portrait camera retains the higher view.
    const wide=clamp01((this.view.aspect-.85)/.45),lookZ=distance*lerp(.55,.72,wide);
    return {pos:{x:4.2*cs+z*sn,y:lerp(4.9,3.4,wide),z:z*cs-4.2*sn},look:{x:lookZ*sn,y:lerp(1.2,.8,wide)-(aiming&&this.view.aspect<.85?.45:0),z:lookZ*cs},fov:fit(lerp(33,42,wide),yaw===0?31:35,this.view.aspect)};
  }
  previewFreeKickAim(selection:Pick<FreeKickSelection,'lane'|'height'>|null):void{
    const g=useGame.getState(),h=g.freeKickHud,marker=this.freeKickAim;
    if(!marker)return;
    const ready=g.screen==='freeKickPractice'&&!g.graphicsLost&&h&&!h.replaying
      &&(h.phase==='ready'||h.phase==='result'&&h.mode==='free');
    const complete=h?.mode==='challenge'&&(h.challenge?.attempts??0)>=FREE_KICK_CHALLENGE_KICKS;
    marker.setTarget(selection&&ready&&!complete&&[-1,0,1].includes(selection.lane)&&['low','high'].includes(selection.height)?freeKickAimTarget(selection):null);
    this.freeKickDirty=true;
  }
  beginFreeKick(selection:FreeKickSelection):void{
    const g=useGame.getState(),d=this.freeKickDrill,h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||g.graphicsLost||!d||!h||h.replaying||!['ready','result'].includes(h.phase))return;
    if(h.mode==='challenge'&&(h.phase!=='ready'||!h.challenge||nextFreeKickPosition(h.challenge)!==h.position))return;
    if(d.phase==='result')d.reset();
    if(!d.start(selection))return;
    this.previewFreeKickAim(null);
    this.freeKickTape?.begin(d);this.freeKickAcc=0;this.freeKickDirty=true;this.view.resetBall();this.view.cheer(null);
    g.set({freeKickHud:{...h,phase:'runup',time:d.time,armed:false,released:false,result:null}});
  }
  releaseFreeKick():void{
    const g=useGame.getState(),d=this.freeKickDrill,h=g.freeKickHud;
    if(g.screen==='freeKickPractice'&&!g.graphicsLost&&d&&h&&!h.replaying&&d.release()){this.freeKickTape?.markRelease(d);g.set({freeKickHud:{...h,released:true,armed:false}});}
  }
  interruptFreeKickPractice():void{
    const g=useGame.getState(),d=this.freeKickDrill,h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||!d||!h)return;
    if(h.replaying){this.stopFreeKickReplay();return;}
    if(!['runup','flight'].includes(h.phase))return;
    this.freeKickTape?.clear();d.reset();this.freeKickAcc=0;this.freeKickDirty=true;this.view.resetBall();this.view.cheer(null);
    g.set({freeKickHud:{...h,phase:'ready',time:d.time,armed:false,released:false,result:null}});
  }
  private disposeFreeKick():void{
    if(typeof document!=='undefined')document.removeEventListener('visibilitychange',this.freeKickVisibility);
    this.freeKickWall?.dispose();this.freeKickWall=null;this.freeKickAim?.dispose();this.freeKickAim=null;this.freeKickDrill?.dispose();this.freeKickDrill=null;
    this.freeKickAcc=0;this.freeKickDirty=false;this.freeKickTape=null;this.freeKickPlayback=null;this.freeKickReplayDirty=false;
  }
  exitFreeKickPractice():void{
    if(useGame.getState().screen!=='freeKickPractice')return;
    this.disposeFreeKick();this.demo();useGame.getState().set({screen:'solo',freeKickHud:null,freeKickTimeline:null});
  }
  private freeKickFrame(real:number):void{
    const g=useGame.getState(),d=this.freeKickDrill,h=g.freeKickHud;
    if(!d||!h||g.graphicsLost||(typeof document!=='undefined'&&document.hidden))return;
    if(h.replaying){this.freeKickReplayFrame(real);return;}
    if(d.phase==='runup'||d.phase==='flight'||d.tailActive){
      this.freeKickAcc+=real;
      while(this.freeKickAcc>=DT&&(d.phase==='runup'||d.phase==='flight'||d.tailActive)){
        const was=d.phase;d.step();this.freeKickAcc-=DT;
        if(was!=='result')this.freeKickTape?.record(d,was!==d.phase);
        if(was==='runup'&&d.phase==='flight')this.audio.play('kick',.8);
        for(const hit of d.world.hits){if(hit.speed>1)this.audio.play(hit.kind,Math.min(1,hit.speed/15));}
      }
      const done=d.result!==null&&h.phase!=='result',time=Math.round(d.time*30)/30;
      if(done&&d.result?.outcome==='goal'){this.audio.play('confirm');this.view.cheer('taker');}
      if(time!==h.time||done||d.phase!==h.phase||d.armed!==h.armed||d.released!==h.released){
        const free=h.mode==='free',challenge=done&&!free&&h.challenge?recordFreeKickChallenge(h.challenge,d.position,d.result?.outcome??null):h.challenge;
        g.set({freeKickHud:{...h,phase:d.phase,time,armed:d.armed,released:d.released,result:d.result,attempts:h.attempts+Number(done&&free),goals:h.goals+Number(done&&free&&d.result?.outcome==='goal'),challenge}});
        if(done&&!free&&challenge!==h.challenge&&challenge?.attempts===FREE_KICK_CHALLENGE_KICKS&&(g.settings.freeKickBest===null||challenge.goals>g.settings.freeKickBest))this.saveSettings({freeKickBest:challenge.goals});
      }
    }else if(!this.freeKickDirty&&!this.view.needsDraw)return;
    this.freeKickDirty=false;
    this.view.pose(d.shooterPose,d.keeper.pose,d.ball);
    this.view.frame(this.freeKickCamera(d,!!this.freeKickAim?.root.visible),d.ball,real,{netTouch:d.phase==='flight'||d.phase==='result',hand:0,real});
  }

  get canReviewFreeKick():boolean{
    const g=useGame.getState();return g.screen==='freeKickPractice'&&g.freeKickHud?.phase==='result'&&!g.freeKickHud.replaying&&!!this.freeKickTape?.ready;
  }
  startFreeKickReplay():void{
    const g=useGame.getState(),h=g.freeKickHud,tape=this.freeKickTape;
    if(!this.canReviewFreeKick||g.graphicsLost||!h||!tape)return;
    this.previewFreeKickAim(null);
    this.freeKickPlayback=tape.start;this.freeKickReplayDirty=true;this.view.resetBall();this.view.cheer(null);
    g.set({freeKickHud:{...h,replaying:true,replayPaused:false},freeKickTimeline:{start:tape.start,end:tape.end,current:tape.start}});
  }
  stopFreeKickReplay():void{
    const g=useGame.getState(),h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||!h?.replaying)return;
    this.freeKickPlayback=null;this.freeKickReplayDirty=false;this.freeKickDirty=true;this.view.resetBall();
    g.set({freeKickHud:{...h,replaying:false,replayPaused:false},freeKickTimeline:null});
  }
  get canJumpFreeKickInput():boolean{return !!useGame.getState().freeKickHud?.replaying&&this.freeKickTape?.inputTime!=null;}
  get canJumpFreeKickStrike():boolean{return !!useGame.getState().freeKickHud?.replaying&&this.freeKickTape?.contactTime!=null;}
  get freeKickReviewMoment(){return useGame.getState().freeKickHud?.replaying?this.freeKickTape?.keyMoment??null:null;}
  jumpFreeKickMoment():void{const moment=this.freeKickReviewMoment;if(moment)this.seekFreeKickReplay(moment.at);}
  jumpFreeKickInput():void{const at=this.freeKickTape?.inputTime;if(at!=null)this.seekFreeKickReplay(at);}
  jumpFreeKickStrike():void{const at=this.freeKickTape?.contactTime;if(at!=null)this.seekFreeKickReplay(at);}
  seekFreeKickReplay(time:number):void{
    const g=useGame.getState(),h=g.freeKickHud,tape=this.freeKickTape;
    if(g.screen!=='freeKickPractice'||!h?.replaying||g.graphicsLost||!tape?.ready||!Number.isFinite(time))return;
    const at=Math.max(tape.start,Math.min(tape.end,time));
    this.freeKickPlayback=at;this.freeKickReplayDirty=true;this.view.resetBall();
    g.set({freeKickHud:{...h,replayPaused:true},freeKickTimeline:{start:tape.start,end:tape.end,current:at}});
  }
  toggleFreeKickReplayPause():void{
    const g=useGame.getState(),h=g.freeKickHud;
    if(g.screen!=='freeKickPractice'||g.graphicsLost||!h?.replaying)return;
    this.freeKickReplayDirty=true;g.set({freeKickHud:{...h,replayPaused:!h.replayPaused}});
  }
  /** Read the two rigs and ball from the recorded shot without stepping
   * physics, the result tail, score or account state. */
  private freeKickReplayFrame(real:number):void{
    const tape=this.freeKickTape,at=this.freeKickPlayback,d=this.freeKickDrill;
    if(!tape||at===null||!d){this.stopFreeKickReplay();return;}
    const paused=!!useGame.getState().freeKickHud?.replayPaused;
    if(paused&&!this.freeKickReplayDirty&&!this.view.needsDraw)return;
    const next=paused?at:Math.min(tape.end,at+Math.max(0,real)*HEADER_REPLAY_RATE);
    const frame=tape.sample(next,this.outS,this.ball,this.outK);
    if(!frame){this.stopFreeKickReplay();return;}
    this.freeKickPlayback=next;this.freeKickReplayDirty=false;
    this.view.pose(this.outS,this.outK,this.ball);
    this.view.frame(this.freeKickCamera(d),this.ball,next-at,{netTouch:frame.contact,hand:0,real:paused?0:real});
    if(!paused&&next>=tape.end){this.stopFreeKickReplay();return;}
    const g=useGame.getState(),timeline=g.freeKickTimeline;
    if(!timeline||Math.abs(next-timeline.current)>=.05)g.set({freeKickTimeline:{start:tape.start,end:tape.end,current:next}});
  }

  private headerDrill:HeaderDrill|null=null;private cornerStage:CornerStage|null=null;
  private headerAcc=0;private headerDirty=false;
  private headerTape:HeaderReplayBuffer|null=null;private headerPlayback:number|null=null;private headerReplayDirty=false;private headerContactView=false;
  /** Separate offline cross modes never enter PK settlement, competitive records
   * or the online protocol. The guarded variant has a real opponent. */
  startHeaderPractice(guarded=false,corner=false):void{
    const g=useGame.getState();if(g.screen!=='solo'||g.duel||g.graphicsLost)return;
    this.disposeCorner();
    this.flow=null;this.stage='menu';this.headerAcc=0;this.headerDirty=true;
    this.headerDrill=corner?this.cornerDrill(1,'header'):new HeaderDrill(this.world,{side:1,arrival:1.4,...(guarded?{guard:0 as const}:{})});
    this.headerTape=new HeaderReplayBuffer(guarded,corner?480:undefined);this.headerPlayback=null;
    const squad=useClub.getState().profile.squad;
    this.dressed(takerProfile(squad.takers[0]!),goalieProfile(squad.keeper),'shooter');
    this.hub.reset('none');this.hub.enabled=false;this.view.only(null);if(this.view.keeper)this.view.keeper.root.visible=guarded;this.view.own.show=0;this.view.clearMarks();this.view.clearShake();this.view.resetBall();this.view.cheer(null);this.hud.clear();
    this.audio.setSlow(false);this.audio.calm();this.audio.sing(0);this.audio.setTension(.12);
    g.set({screen:'headerPractice',headerTimeline:null,headerHud:{...(guarded?{guarded:true as const}:{}),pace:guarded?1:HEADER_PRACTICE_PACE,freePace:guarded?1:HEADER_PRACTICE_PACE,phase:'ready',attempts:0,goals:0,fastAttempts:0,fastGoals:0,result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false,mode:'free',challenge:null,...(corner?{corner:{side:1 as const,finish:'header' as const,struck:false}}:{})},paused:false,pauseReason:null});
    if(corner){
      // The taker is a team mate of the player's ace, who attacks the ball.
      const ace=takerProfile(squad.takers[0]!),mate=takerProfile(squad.takers[1]??squad.takers[0]!);
      this.cornerStage=new CornerStage(this.view,{look:mate.look,kit:ace.art?.kit??clubOf(ace.club).outfield,number:mate.number,name:mate.name.en.split(' ').pop()!.toUpperCase(),sponsor:'',keeper:false,art:mate.art});
    }
  }
  startCornerPractice():void{this.startHeaderPractice(true,true);}
  private cornerDrill(side:-1|1,finish:CrossTechnique):HeaderDrill{return new HeaderDrill(this.world,{side,arrival:2,guard:0,corner:{swing:'out'}},finish);}
  private disposeCorner():void{this.cornerStage?.dispose();this.cornerStage=null;}
  /** Corner and finish are chosen before the ball is struck; a running set keeps its alternating sides. */
  selectCorner(pick:{side?:-1|1;finish?:CrossTechnique}):void{
    const g=useGame.getState(),h=g.headerHud,c=h?.corner;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||!c||!this.headerDrill||h.replaying||!['ready','interrupted','result'].includes(h.phase))return;
    const next=h.mode==='guardedSet'?h.guardedChallenge&&nextGuardedCross(h.guardedChallenge):null;
    const side=h.mode==='guardedSet'?next?.side??c.side:pick.side??c.side,finish=pick.finish??c.finish;
    if(finish===c.finish&&(h.mode==='guardedSet'||side===c.side))return;
    this.headerDrill=this.cornerDrill(side,finish);this.resetHeaderPicture();
    g.set({headerHud:{...h,corner:{side,finish,struck:false},phase:'ready',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null}});
  }
  private resetHeaderPicture():void{
    this.headerDrill?.interrupt();this.headerTape?.clear();this.headerPlayback=null;this.headerAcc=0;this.headerDirty=true;this.view.resetBall();this.view.cheer(null);
  }
  /** Switching only between judged/idle crosses preserves the independent free
   * practice and five-cross scores, with no change to saved PK state. */
  selectHeaderMode(mode:HeaderMode):void{
    const g=useGame.getState(),h=g.headerHud;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||!this.headerDrill||h.replaying||h.mode===mode||!['ready','interrupted','result'].includes(h.phase)||(h.guarded?mode==='target':isGuardedSet(mode)||isVolleyMode(mode))||(h.corner&&isVolleyMode(mode)))return;
    if(isVolleyMode(mode)!==isVolleyMode(h.mode))this.headerDrill=new HeaderDrill(this.world,{side:1,arrival:1.4,guard:0},isVolleyMode(mode)?'volley':'header');
    this.resetHeaderPicture();g.set({headerHud:{...h,mode,pace:headerPaceFor(mode,h.freePace),phase:'ready',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false,challenge:mode==='target'?(h.challenge??beginHeaderTarget(()=>this.rand())):h.challenge,...(mode==='guardedSet'?{guardedChallenge:h.guardedChallenge??(h.corner?beginCornerChallenge(()=>this.rand(),h.corner.side):beginGuardedCrossChallenge(()=>this.rand()))}:mode==='volleySet'?{volleyChallenge:h.volleyChallenge??beginGuardedCrossChallenge(()=>this.rand())}:{})}});
  }
  /** Select the next free cross's playback pace, never alter a live or
   * recorded cross, a target challenge, or persisted practice settings. */
  selectHeaderPace(pace:HeaderPace):void{
    const g=useGame.getState(),h=g.headerHud;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||!this.headerDrill||h.mode!=='free'||h.replaying||!['ready','interrupted','result'].includes(h.phase)||(pace!==HEADER_PRACTICE_PACE&&pace!==1)||h.freePace===pace)return;
    g.set({headerHud:{...h,freePace:pace,...(h.phase==='result'?{}:{pace})}});
  }
  restartHeaderChallenge():void{
    const g=useGame.getState(),h=g.headerHud;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||!this.headerDrill||h.replaying||!['ready','result'].includes(h.phase))return;
    if(h.mode==='target'&&h.challenge&&h.challenge.attempts>=HEADER_TARGET_CROSSES){
      this.resetHeaderPicture();g.set({headerHud:{...h,phase:'ready',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false,challenge:beginHeaderTarget(()=>this.rand())}});
    }else if(isGuardedSet(h.mode)){
      const active=h.mode==='volleySet'?h.volleyChallenge:h.guardedChallenge;
      if(!active||active.attempts<GUARDED_CROSSES)return;
      this.resetHeaderPicture();const run=h.corner?beginCornerChallenge(()=>this.rand(),active.feeds[0]!.side):beginGuardedCrossChallenge(()=>this.rand());
      g.set({headerHud:{...h,phase:'ready',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false,...(h.mode==='volleySet'?{volleyChallenge:run}:{guardedChallenge:run})}});
    }
  }
  serveHeader():void{this.beginHeaderCross(false);}
  /** The completed free attempt can be repeated with the identical side
   * and arrival time. Target challenges always use a new randomized cross. */
  retryHeader():void{this.beginHeaderCross(true);}
  private beginHeaderCross(retry:boolean):void{
    const g=useGame.getState(),h=g.headerHud,d=this.headerDrill;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||!d||h.replaying||(h.phase!=='ready'&&h.phase!=='interrupted'&&h.phase!=='result'))return;
    if(h.mode==='target'&&(!h.challenge||h.challenge.attempts>=HEADER_TARGET_CROSSES))return;
    if(retry&&((h.mode!=='free'&&h.mode!=='volley')||h.phase!=='result'||!d.result))return;
    const lane=()=>([-1,0,1] as const)[Math.min(2,Math.floor(this.rand()*3))]!;
    if(isGuardedSet(h.mode)){
      const run=h.mode==='volleySet'?h.volleyChallenge:h.guardedChallenge;const feed=run&&nextGuardedCross(run);if(!feed)return;d.serve(feed);
    }else if(retry)d.serve();
    else if(h.corner){const feed:HeaderServe={side:h.corner.side,guard:lane(),...cornerFeed(()=>this.rand())};d.serve(feed);}
    else d.serve({side:this.rand()<.5?-1:1,arrival:1.25+this.rand()*.4,...(h.guarded?{guard:lane()}:{})});
    this.headerTape?.clear();this.headerTape?.record(d.time,d.pose,d.ball,false,true,d.guarded?d.keeperPose:undefined);this.headerPlayback=null;
    this.headerAcc=0;this.headerDirty=true;this.view.resetBall();this.view.cheer(null);
    g.set({headerHud:{...h,pace:headerPaceFor(h.mode,h.freePace),phase:'cross',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false,...(h.corner?{corner:{...h.corner,side:d.serveFeed.side,struck:false}}:{})}});
  }
  diveHeader(aim:HeaderAim):void{
    const g=useGame.getState(),h=g.headerHud,d=this.headerDrill;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h||h.replaying||h.phase!=='cross'||!d?.dive(aim))return;
    this.headerTape?.markInput(d.time,d.pose,d.ball,d.guarded?d.keeperPose:undefined);
    g.set({headerHud:{...h,phase:'dive'}});
  }
  /** Backgrounding or lost graphics cancels an unjudged cross, never a score. */
  interruptHeaderPractice():void{
    const g=useGame.getState(),h=g.headerHud,d=this.headerDrill;
    if(g.screen!=='headerPractice'||!h||!d)return;
    if(h.replaying){this.stopHeaderReplay();return;}
    if(!['cross','dive','contact'].includes(h.phase))return;
    d.interrupt();this.headerTape?.clear();this.headerPlayback=null;this.headerAcc=0;this.headerDirty=true;this.view.resetBall();
    g.set({headerHud:{...h,...(h.corner?{corner:{...h.corner,struck:false}}:{}),phase:'interrupted',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false}});
  }
  exitHeaderPractice():void{
    if(useGame.getState().screen!=='headerPractice')return;
    this.disposeCorner();this.headerDrill=null;this.headerTape=null;this.headerPlayback=null;this.headerAcc=0;this.headerDirty=false;this.demo();useGame.getState().set({screen:'solo',headerHud:null,headerTimeline:null});
  }
  get canReviewHeader():boolean{
    const g=useGame.getState();
    return g.screen==='headerPractice'&&g.headerHud?.phase==='result'&&!g.headerHud.replaying&&!!this.headerTape?.ready;
  }
  startHeaderReplay():void{
    const g=useGame.getState(),h=g.headerHud,tape=this.headerTape;
    if(!this.canReviewHeader||g.graphicsLost||!h||!tape)return;
    this.headerPlayback=tape.start;this.headerReplayDirty=true;this.headerContactView=false;this.view.resetBall();this.view.cheer(null);
    g.set({headerHud:{...h,replaying:true,replayPaused:false},headerTimeline:{start:tape.start,end:tape.end,current:tape.start}});
  }
  stopHeaderReplay():void{
    const g=useGame.getState(),h=g.headerHud;
    if(g.screen!=='headerPractice'||!h?.replaying)return;
    this.headerPlayback=null;this.headerReplayDirty=false;this.headerContactView=false;this.headerDirty=true;this.view.resetBall();
    g.set({headerHud:{...h,replaying:false,replayPaused:false},headerTimeline:null});
  }
  get canJumpHeaderInput():boolean{
    const g=useGame.getState();
    return g.screen==='headerPractice'&&!!g.headerHud?.replaying&&this.headerTape?.inputTime!=null;
  }
  jumpHeaderInput():void{
    const at=this.headerTape?.inputTime;if(at!=null)this.setHeaderReplayCursor(at,false);
  }
  get canJumpHeaderContact():boolean{
    const g=useGame.getState();
    return g.screen==='headerPractice'&&!!g.headerHud?.replaying&&this.headerTape?.contactTime!=null;
  }
  jumpHeaderContact():void{
    const at=this.headerTape?.contactTime;if(at!=null)this.setHeaderReplayCursor(at,true);
  }
  /** Seeking never advances the judged physics; it pauses on a recorded frame. */
  seekHeaderReplay(time:number):void{this.setHeaderReplayCursor(time,false);}
  private setHeaderReplayCursor(time:number,contactView:boolean):void{
    const g=useGame.getState(),h=g.headerHud,tape=this.headerTape;
    if(g.screen!=='headerPractice'||!h?.replaying||g.graphicsLost||!tape?.ready||!Number.isFinite(time))return;
    const at=Math.max(tape.start,Math.min(tape.end,time));
    this.headerPlayback=at;this.headerContactView=contactView;this.headerReplayDirty=true;
    this.view.resetBall();g.set({headerHud:{...h,replayPaused:true},headerTimeline:{start:tape.start,end:tape.end,current:at}});
  }
  toggleHeaderReplayPause():void{
    const g=useGame.getState(),h=g.headerHud;
    if(g.screen!=='headerPractice'||g.graphicsLost||!h?.replaying)return;
    const paused=!h.replayPaused;
    if(!paused)this.headerContactView=false;
    this.headerReplayDirty=true;g.set({headerHud:{...h,replayPaused:paused},...(this.headerTape&&this.headerPlayback!==null?{headerTimeline:{start:this.headerTape.start,end:this.headerTape.end,current:this.headerPlayback}}:{})});
  }
  /** Draw only immutable recorded poses and ball states; the judged physical
   * world, tail animation, attempts and challenge best are not stepped here. */
  private headerReplayFrame(real:number,d:HeaderDrill):void{
    const tape=this.headerTape,at=this.headerPlayback;
    if(!tape||at===null){this.stopHeaderReplay();return;}
    const paused=!!useGame.getState().headerHud?.replayPaused;
    if(paused&&!this.headerReplayDirty&&!this.view.needsDraw)return;
    const next=paused?at:Math.min(tape.end,at+Math.max(0,real)*HEADER_REPLAY_RATE);
    const frame=tape.sample(next,this.outS,this.ball,d.guarded?this.outK:undefined);
    if(!frame){this.stopHeaderReplay();return;}
    this.headerPlayback=next;this.headerReplayDirty=false;
    this.view.pose(this.outS,d.guarded?this.outK:d.offPitch,this.ball);
    const p=this.ball.pos;
    // The side close-up is anchored at the real strike/ball contact
    // sample, not at a fabricated ideal point. Resume returns to wide view.
    const corner=this.cornerStage?.shot(d,next,this.ball.pos,paused?0:next-at,this.reducedMotion?.matches??false);
    const camera=this.headerContactView&&paused
      ?{pos:{x:p.x+(d.technique==='volley'&&p.x<0?-3.45:3.45),y:p.y+.65,z:p.z+.8},look:{x:p.x,y:p.y+(d.technique==='volley'?(this.view.aspect>=1?-.37:-.10):this.view.aspect>=1?-.27:-.05),z:p.z+.55},fov:fit(38,55,this.view.aspect)}
      :corner??{pos:{x:6.3,y:3,z:16.7},look:{x:0,y:1.65,z:5.8},fov:fit(34,53,this.view.aspect)};
    this.view.frame(camera,this.ball,next-at,{netTouch:frame.contact,hand:0,real:paused?0:real});
    if(!paused&&next>=tape.end){this.stopHeaderReplay();return;}
    // Keep the slider responsive without a React render at every 120 Hz pose.
    const g=useGame.getState(),timeline=g.headerTimeline;
    if(!timeline||Math.abs(next-timeline.current)>=.05)g.set({headerTimeline:{start:tape.start,end:tape.end,current:next}});
  }
  private headerFrame(real:number):void{
    const g=useGame.getState(),d=this.headerDrill,h=g.headerHud;
    if(!d||!h||g.graphicsLost||(typeof document!=='undefined'&&document.hidden))return;
    if(h.replaying){this.headerReplayFrame(real,d);return;}
    const pace=headerPaceFor(h.mode,h.pace);
    if((h.phase!=='ready'&&h.phase!=='interrupted'&&h.phase!=='result')||d.tailActive){
      this.headerAcc+=real*pace;
      while(this.headerAcc>=DT&&(!d.result||d.tailActive)){
        const judged=!!d.result,contact=!!d.contact;d.step();this.headerAcc-=DT;
        if(!judged)this.headerTape?.record(d.time,d.pose,d.ball,!!d.contact,(!contact&&!!d.contact)||!!d.result,d.guarded?d.keeperPose:undefined);
      }
      if(d.result&&h.phase!=='result'){
        const free=h.mode==='free',footed=h.mode==='volley'||free&&h.corner?.finish==='volley',full=free&&!footed&&h.pace===1,teaching=free&&!footed&&!full,goal=d.result==='goal',challenge=h.mode==='target'&&h.challenge?recordHeaderTarget(h.challenge,d.result,this.world.crossing):h.challenge;
        const guardedChallenge=h.mode==='guardedSet'&&h.guardedChallenge?recordGuardedCross(h.guardedChallenge,d.result):h.guardedChallenge;
        const volleyChallenge=h.mode==='volleySet'&&h.volleyChallenge?recordGuardedCross(h.volleyChallenge,d.result):h.volleyChallenge;
        g.set({headerHud:{...h,phase:'result',attempts:h.attempts+Number(teaching),goals:h.goals+Number(teaching&&goal),fastAttempts:h.fastAttempts+Number(full),fastGoals:h.fastGoals+Number(full&&goal),result:d.result,timingHint:d.timingHint,...(footed?{volleyAttempts:(h.volleyAttempts??0)+1,volleyGoals:(h.volleyGoals??0)+Number(goal)}:{}),contactLeadMs:d.contactLeadMs??null,goalLane:gradeHeaderTarget(0,d.result,this.world.crossing).actual,guardedReview:d.guardedReview??null,challenge,...(guardedChallenge?{guardedChallenge}:{}),...(volleyChallenge?{volleyChallenge}:{})}});
        // Only a fully adjudicated target set can create or improve the local best.
        // Free crosses, interruptions and incomplete sets never change it.
        if(h.mode==='target'&&challenge?.attempts===HEADER_TARGET_CROSSES&&(g.settings.headerTargetBest===null||challenge.hits>g.settings.headerTargetBest))this.saveSettings({headerTargetBest:challenge.hits});
        if(h.mode==='guardedSet'&&guardedChallenge!==h.guardedChallenge&&guardedChallenge?.attempts===GUARDED_CROSSES){
          const key=h.corner?'cornerBest':'guardedCrossBest',best=g.settings[key];
          if(best===null||guardedChallenge.goals>best)this.saveSettings({[key]:guardedChallenge.goals});
        }
        if(h.mode==='volleySet'&&volleyChallenge!==h.volleyChallenge&&volleyChallenge?.attempts===GUARDED_CROSSES&&(g.settings.volleyCrossBest===null||volleyChallenge.goals>g.settings.volleyCrossBest))this.saveSettings({volleyCrossBest:volleyChallenge.goals});
        if(d.result==='goal'){this.audio.play('confirm');this.view.cheer('taker');}
        else if(d.result==='saved')this.view.cheer('keeper');
      }
      else if(d.contact&&!d.result&&h.phase!=='contact'){g.set({headerHud:{...h,phase:'contact'}});this.audio.play('kick',.7);}
      // The corner leaves the taker's boot: the lane buttons open now.
      const now=useGame.getState().headerHud;
      if(now?.corner&&!now.corner.struck&&d.struck){g.set({headerHud:{...now,corner:{...now.corner,struck:true}}});this.audio.play('kick',.9);}
    }else if(!this.headerDirty&&!this.view.needsDraw)return;
    this.headerDirty=false;
    this.view.pose(d.pose,d.guarded?d.keeperPose:d.offPitch,d.ball);
    const shot=this.cornerStage?.shot(d,d.time,d.ball.pos,real*pace,this.reducedMotion?.matches??false)??{pos:{x:6.3,y:3,z:16.7},look:{x:0,y:1.65,z:5.8},fov:fit(34,53,this.view.aspect)};
    this.view.frame(shot,d.ball,real*pace,{netTouch:!!d.contact,hand:0,real});
  }

  // ---- public actions -------------------------------------------------
  startMatch(cfg: MatchConfig): void { this.beginMatch(cfg); }
  private beginMatch(cfg:MatchConfig,rematch?:SoloRematch):void {
    this.reviewedMatch=null;this.reviewedPracticeSummary=null;
    if (cfg.mode !== 'shootout') cfg = { ...cfg, soloLength: soloLength(cfg.soloLength ?? useGame.getState().settings.soloLength) };
    this.audio.play('confirm');
    const shootout=cfg.mode==='shootout'?(cfg.suddenOnly?createSuddenDeath:createShootout)(this.rand()<0.5?'you':'cpu'):null;
    // Account refresh/reconnect can replace the current club in the middle
    // of a local match. Freeze the chosen players and their levels at kickoff.
    const {squad,owned}=useClub.getState().profile,playerLineup={squad:{keeper:squad.keeper,takers:[...squad.takers]},owned:{...owned}};
    const lineup=this.lineUp(cfg,playerLineup.squad);
    if(rematch){if(cfg.mode==='shooter')lineup.keepers=[...rematch.opponents];else if(cfg.mode==='keeper')lineup.takers=[...rematch.opponents];}
    this.flow = { kind: 'match', cfg, rematch, shootout, kicks: [], setups: [], playerLineup, ...lineup };
    this.metId = ''; this.weather();
    useGame.getState().set({ screen: 'play', paused: false,pauseReason:null, result: null });
    this.nextKick();
  }
  /** The kind of kick for keys and gamepads (a flick chooses its own). Ignored once the run-up has begun. */
  choose(technique: Technique): void {
    if (!useGame.getState().hud.choosing) return;
    this.hub.kind = technique; this.audio.play('tick', 0.5); useGame.getState().patchHud({ technique });
    const f=this.flow;if(f?.kind==='practice'&&f.s.human==='shooter'&&f.s.choose)f.chosenTechnique=technique;
    if (!this.scenario) this.saveSettings({ technique });
  }
  private shuffle<T>(list: readonly T[]): T[] {
    const o = [...list];
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!]; }
    return o;
  }
  /** The CPU's people for this match, in the order in which they come. The cup names its own, unless they play for you. */
  private lineUp(cfg: MatchConfig,mine:Squad): { keepers: readonly string[]; takers: readonly string[] } {
    if (cfg.daily !== undefined) { const {keepers,takers}=dailyChallenge(cfg.daily); return {keepers,takers}; }
    if (cfg.survival) return cfg.mode==='keeper'?{keepers:['mizuno'],takers:this.shuffle(SHOOTERS.map(p=>p.id))}:{ keepers: this.shuffle(KEEPERS.map(k=>k.id)), takers: ['aoi'] };
    if (cfg.cup !== undefined) { const taken = new Set(membersOf(mine)), c = CUP[cfg.cup]!; return { keepers: [standIn(c.keeper, taken)], takers: [standIn(c.shooter, taken)] }; }
    return { keepers: this.shuffle(cpuPool('keeper', cfg.difficulty, mine)), takers: this.shuffle(cpuPool('taker', cfg.difficulty, mine)) };
  }
  private weather(): void { const now = pickAmbience(useGame.getState().settings.ambience, this.rand()); this.view.setAmbience(now); this.audio.setRain(now === 'rain'); }
  startTutorial(course:Course,step=0,single=false):void{
    if(!Number.isInteger(step)||step<0||step>=COURSES[course].length)return;
    this.reviewedMatch=null;this.reviewedPracticeSummary=null;
    const chosen=single&&course==='full';
    this.flow={kind:'tutorial',course,step,...(chosen?{single:true}:{})};
    useGame.getState().set({screen:'play',paused:false,pauseReason:null,...(chosen?{tutorialPickerOpen:true}:{})});
    this.nextKick();
  }
  tutorialExit():void{
    const f=this.flow;if(f?.kind!=='tutorial')return;
    const single=f.single;this.quit();
    if(single)useGame.getState().set({screen:'solo',tutorialPickerOpen:true});
  }
  tutorialNext(): void {
    if (this.flow?.kind !== 'tutorial') return;
    const h = useGame.getState().hud; if (!h.tutorial || h.replay || (!h.tutorial.watch && !h.tutorial.done)) return;
    if(this.flow.single){this.tutorialExit();return;}
    const { course, step } = this.flow; if (step < COURSES[course].length - 1) { this.startTutorial(course, step + 1); return; }
    this.quit();
    if (course === 'first') {
      // Match the home action: authentication must not block a new player.
      if (useClub.getState().net !== 'online') this.startMatch({ mode: 'shootout', difficulty: useGame.getState().settings.difficulty, opponent: null });
      else this.play();
    }
  }
  tutorialRetry(): void {
    const f = this.flow, h = useGame.getState().hud;
    if (f?.kind !== 'tutorial' || h.tutorial?.watch || !this.sim?.result || h.replay) return;
    f.retry = { ...this.sim.o, runUp: this.sim.runUp }; this.nextKick();
  }
  tutorialReview(): void {
    const f = this.flow, h = useGame.getState().hud;
    if (f?.kind !== 'tutorial' || h.tutorial?.watch || !this.sim?.result || h.replay) return;
    this.stage = 'replay'; this.stageT = 0; this.replayT = Math.max(this.buffer.start, -0.8);
    this.angle = 'strike'; this.follow = 0; this.audio.setSlow(true, 2600); this.view.resetBall();
    useGame.getState().patchHud({ replay: true });
  }
  startDaily(dare?:number): void {
    const c = dailyChallenge(dayOf(Date.now()));
    this.startMatch({ mode:c.role, difficulty:'pro', opponent:null, daily:c.day, ...(dare===undefined?{}:{dare}) });
  }
  /** A past deterministic challenge is always practice; no streak, best or match record mutation. */
  startDailyArchive(day:number,dare?:number):void {
    if(!isDailyArchiveDay(day,dayOf(Date.now())))return;
    const c=dailyChallenge(day);
    this.startMatch({mode:c.role,difficulty:'pro',opponent:null,daily:day,dailyArchive:true,...(dare===undefined?{}:{dare})});
  }
  /** The home card of a challenge: the same five kicks, or today's without a comparison once they are over a week old. */
  acceptDare():void {
    const {dare,set}=useGame.getState();if(!dare)return;
    set({dare:null});
    const today=dayOf(Date.now());
    if(dare.day===today)this.startDaily(dare.score);
    else if(isDailyArchiveDay(dare.day,today))this.startDailyArchive(dare.day,dare.score);
    else this.startDaily();
  }
  /** Fixed Pro, level-one card in either role: separate from rewards and the regular series. */
  startSurvival(role:Role='shooter'): void { this.startMatch({mode:role,difficulty:'pro',opponent:null,survival:true}); }
  /** Quick pressure practice, no fabricated prior kicks, coins or normal records. */
  startSuddenDeath(): void { this.startMatch({mode:'shootout',difficulty:useGame.getState().settings.difficulty,opponent:null,suddenOnly:true}); }
  startCup(): void {
    const stage = useGame.getState().settings.cup.stage, c = CUP[stage]!;
    this.startMatch({mode:'shootout',difficulty:c.difficulty,opponent:c.keeper,cup:stage});
  }
  practiceRetry(): void { if (this.flow?.kind !== 'practice' || this.practiceSetComplete || !this.practiceOptions) return; this.retryPractice = true; this.nextKick(); }
  /** Change only the presentation pace after explicit player confirmation; retain drill and session totals. */
  practiceAdvanceSpeed(): void {
    const f=this.flow;
    if(f?.kind!=='practice'||this.practiceSetComplete||this.stage!=='after'||useGame.getState().paused||f.s.trialCard||(f.tour&&targetTourDone(f.tour)))return;
    const scale=nextPracticeSpeed(f.s.scale,f.paceStreak);
    if(scale===null)return;
    f.s={...f.s,scale};f.paceStreak=0;
    this.retryPractice=false;
    this.nextKick();
  }
  practiceNext(): void {
    const f=this.flow;if(f?.kind!=='practice')return;
    if(this.practiceSetComplete){this.finishPractice();return;}
    if(f.setTrack&&!this.sim?.result)f.setTrack.eligible=false;
    if(f.tour){
      if(targetTourDone(f.tour)){f.progress=emptyPractice();f.byPace=[];f.byRunUp=[];f.byOpponent=[];f.recentResults=[];f.paceStreak=0;f.recordImproved=false;f.tourLap=beginTourLap();}
      else if(!this.sim?.result&&f.tourLap)f.tourLap.eligible=false;
      f.tour=nextTargetTour(f.tour);
      f.s={...f.s,targetZone:targetTourZone(f.tour)};
    }
    this.nextKick();
  }
  practiceReview(): void { if (this.flow?.kind !== 'practice' || !this.sim?.result) return; this.stage = 'replay'; this.follow = 0; this.reviewPaused = false; this.reviewLoop=false; this.reviewAngle = 'strike'; this.restedReview=null; this.replayT = this.buffer.start;this.replayEffectsDirty=true; this.audio.setSlow(this.reviewRate<1,2600); useGame.getState().patchHud({replay:true,reviewPaused:false,reviewLoop:false,reviewTimeline:this.reviewTimeline(),reviewAngle:this.reviewAngle,reviewRate:this.reviewRate,reviewHidden:false,reviewMarks:true}); }
  practiceToggle(): void {
    if (this.flow?.kind !== 'practice' || this.stage !== 'replay') return;
    // Play from the beginning after the final frame; a pause midway resumes in place.
    if(this.reviewPaused&&this.replayT>=this.buffer.end){this.replayT=this.buffer.start;this.replayEffectsDirty=true;}
    this.reviewPaused = !this.reviewPaused;
    useGame.getState().patchHud({reviewPaused:this.reviewPaused,reviewTimeline:this.reviewTimeline()});
  }
  private reviewTimeline() { return {start:this.buffer.start,end:this.buffer.end,current:this.replayT}; }
  practiceCanSeek(t: number | null): boolean { return this.flow?.kind === 'practice' && this.stage === 'replay' && replayHasTime(t, this.buffer.start, this.buffer.end); }
  get practiceCanLoop():boolean{return this.flow?.kind==='practice'&&this.stage==='replay'&&this.buffer.start<0&&this.buffer.end>=0;}
  /** Loop only the lead-up to contact, never simulate a new kick. */
  practiceToggleLoop():void{
    if(!this.practiceCanLoop)return;
    this.reviewLoop=!this.reviewLoop;
    if(this.reviewLoop){this.replayT=this.buffer.start;this.reviewPaused=false;this.replayEffectsDirty=true;this.follow=0;}
    useGame.getState().patchHud({reviewLoop:this.reviewLoop,reviewPaused:this.reviewPaused,reviewTimeline:this.reviewTimeline()});
  }
  practicePlant(): void { this.practiceSeek(this.buffer.plantTime); }
  practiceSeek(t: number): void {
    if (this.flow?.kind !== 'practice' || this.stage !== 'replay' || !Number.isFinite(t)) return;
    const target=Math.max(this.buffer.start,Math.min(this.buffer.end,t));
    if(target!==this.replayT)this.replayEffectsDirty=true;
    this.replayT=target;this.reviewPaused = true;
    if(this.reviewLoop&&target>0)this.reviewLoop=false;
    useGame.getState().patchHud({reviewPaused:true,reviewLoop:!!this.reviewLoop,reviewTimeline:this.reviewTimeline()});
  }
  practiceCycleRate():void {
    if(this.flow?.kind!=='practice'||this.stage!=='replay')return;
    this.reviewRate=nextPracticeReplayRate(this.reviewRate);this.audio.setSlow(this.reviewRate<1,2600);
    useGame.getState().patchHud({reviewRate:this.reviewRate});
  }
  practiceAngle(): void {
    if(this.flow?.kind!=='practice'||this.stage!=='replay')return;
    this.reviewAngle=nextReplayAngle(this.reviewAngle);
    useGame.getState().patchHud({reviewAngle:this.reviewAngle});
  }
  /** Only a selected recorded pose can be captured. Redraw at zero elapsed time;
   * copying the framebuffer happens synchronously, before PNG compression. */
  async practiceCaptureFrame():Promise<File|null>{
    if(this.flow?.kind!=='practice'||this.stage!=='replay'||!this.reviewPaused||!this.sim?.result||useGame.getState().paused||useGame.getState().graphicsLost)return null;
    try{
      this.playReplay(0);
      if(this.stage!=='replay')return null;
      return await copyReplayStill(this.view.renderer.domElement);
    }catch{return null;}
  }
  practiceToggleMarks():void {
    if(this.flow?.kind!=='practice'||this.stage!=='replay')return;
    const g=useGame.getState();g.patchHud({reviewMarks:g.hud.reviewMarks===false});
  }
  practiceToggleControls():void {
    if(this.flow?.kind!=='practice'||this.stage!=='replay')return;
    const g=useGame.getState();g.patchHud({reviewHidden:!g.hud.reviewHidden});
  }
  /** The just-finished CPU match owns these setups. Never persist or send them. */
  practiceFromResult(index: number): void {
    const f = this.flow,g=useGame.getState();
    if (f?.kind !== 'match' || g.screen !== 'result'||!g.result) return;
    const kick = f.kicks[index], setup = f.setups[index];
    if (!kick || !setup) return;
    this.reviewedMatch={flow:f,result:g.result};
    const {world,seed,...replaySetup}=setup;
    void world;void seed; // The live physics world and exact first seed belong only to the retry.
    this.startPractice({
      human: kick.role, view: kick.role, difficulty: kick.difficulty, patch: {},
      shooter: setup.shooter.id, keeper: setup.keeper.id, scale: 1, choose: true,replaySetup,returnToResult:true,
      marks: kick.role === 'keeper' ? 'shooter' : 'keeper', gaze: false,
    }, setup);
  }
  practiceFromSummary(attempt:number):void{
    const g=useGame.getState(),summary=g.practiceSummary;
    if(g.screen!=='practiceSummary'||!summary)return;
    const retry=retryPracticeScenario(summary,attempt);if(!retry)return;
    if(!summary.scenario.returnToPracticeSummary||!this.reviewedPracticeSummary)this.reviewedPracticeSummary=summary;
    this.startPractice(retry.scenario,{...retry.setup,world:this.world});
  }
  focusPracticeFromSummary(s:Scenario):void{
    const g=useGame.getState(),summary=g.practiceSummary;
    if(g.screen!=='practiceSummary'||!summary||s.human!==summary.scenario.human)return;
    if(!summary.scenario.returnToPracticeSummary||!this.reviewedPracticeSummary)this.reviewedPracticeSummary=summary;
    const next:Scenario={...s,patch:{...s.patch},returnToPracticeSummary:true};
    delete next.manualRecord;delete next.returnToResult;delete next.returnToStats;delete next.returnToSetup;
    this.startPractice(next);
  }
  startCardTrial(id:string,slot?:number,origin?:'shop',album?:AlbumBrowsing,maxPreview?:true):void{
    const scenario=cardTrialScenario(id,useClub.getState().profile,useGame.getState().settings.difficulty,slot,origin,maxPreview);
    if(scenario){
      if(origin!=='shop'&&album&&scenario.trialCard)scenario.trialCard={...scenario.trialCard,album:{...album,options:{...album.options}}};
      this.startPractice(scenario);
    }
  }
  switchCardTrialLevel():void{
    const g=useGame.getState();
    if(g.screen!=='practiceSummary'||!g.practiceSummary)return;
    const next=alternateCardTrial(g.practiceSummary,useClub.getState().profile);
    if(next)this.startPractice(next);
  }
  startPractice(s: Scenario, setup: KickOptions | null = null,priorSet?:SetReference): void {
    if(!s.returnToResult&&!s.returnToPracticeSummary)this.reviewedMatch=null;
    if(!s.returnToPracticeSummary)this.reviewedPracticeSummary=null;
    this.practiceOptions = setup; this.retryPractice = !!setup;
    const tour=s.human==='shooter'&&s.targetTour&&!s.releaseDrill?beginTargetTour():null;
    this.flow = { kind: 'practice', s:tour?{...s,targetZone:targetTourZone(tour)}:s, progress: emptyPractice(), byPace:[],byRunUp:[],byOpponent:[],recentResults:[], paceStreak: 0,recordImproved:false,tour,recordKey:null,previousRecordKey:null,recordStreak:0,tourLap:tour?beginTourLap():null,setTrack:beginSetComparison(s),priorSet };
    useGame.getState().set({ screen: 'play', paused: false,pauseReason:null, result: null,practiceSummary:null });
    this.nextKick();
  }
  get practiceSetComplete():boolean{const f=this.flow;return f?.kind==='practice'&&!f.tour&&!!f.s.limit&&f.progress.attempts>=f.s.limit;}
  get canFinishPractice():boolean {const f=this.flow;return f?.kind==='practice'&&f.progress.attempts>0;}
  finishPractice():void {
    const f=this.flow;if(f?.kind!=='practice')return;
    const summary=createPracticeSummary(f.s,f.progress,f.tour,f.byPace,{track:f.setTrack??null,prior:f.priorSet},f.recentResults,!!f.recordImproved,f.byRunUp,f.byOpponent);if(!summary)return;
    const previous=f.s.returnToResult||f.s.returnToPracticeSummary?this.reviewedMatch:null;
    const previousPractice=f.s.returnToPracticeSummary?this.reviewedPracticeSummary:null;
    this.quit();this.reviewedMatch=previous;this.reviewedPracticeSummary=previousPractice;useGame.getState().set({screen:'practiceSummary',practiceSummary:summary});
  }
  get canReturnToPracticeSummary():boolean{
    const g=useGame.getState(),f=this.flow;
    return !!this.reviewedPracticeSummary&&((g.screen==='play'&&f?.kind==='practice'&&!!f.s.returnToPracticeSummary)
      ||(g.screen==='practiceSummary'&&!!g.practiceSummary?.scenario.returnToPracticeSummary));
  }
  returnToPracticeSummary():void{
    const previous=this.reviewedPracticeSummary;if(!previous||!this.canReturnToPracticeSummary)return;
    const match=this.reviewedMatch;
    if(useGame.getState().screen==='play')this.quit();
    this.reviewedPracticeSummary=null;this.reviewedMatch=match;
    useGame.getState().set({screen:'practiceSummary',practiceSummary:previous,paused:false,pauseReason:null});
  }
  get canReturnToMatchSetup():boolean {const f=this.flow;return f?.kind==='practice'&&f.s.returnToSetup===true;}
  returnToMatchSetup():void {if(!this.canReturnToMatchSetup)return;this.quit();useGame.getState().set({screen:'setup'});}
  get canReturnToStats():boolean{const f=this.flow;return f?.kind==='practice'&&f.s.returnToStats===true;}
  returnToStats():void{const f=this.flow;if(f?.kind!=='practice'||!this.canReturnToStats)return;const role=f.s.view;this.quit();useGame.getState().set({screen:'stats',statsRole:role});}
  private get trialOrigin():{id:string;slot:number|null;origin?:'shop';album?:AlbumBrowsing}|null{
    const g=useGame.getState(),f=this.flow,s=g.screen==='practiceSummary'?g.practiceSummary?.scenario:g.screen==='play'&&f?.kind==='practice'?f.s:undefined;
    return s?.trialCard&&!s.returnToPracticeSummary?{id:s.trialCard.id,slot:s.trialCard.slot??null,...(s.trialCard.origin?{origin:s.trialCard.origin}:s.trialCard.album?{album:s.trialCard.album}:{})}:null;
  }
  get canReturnToTeam():boolean{const origin=this.trialOrigin;return !!origin&&origin.origin!=='shop';}
  get canReturnToShop():boolean{return this.trialOrigin?.origin==='shop';}
  returnToTeam():void{
    const origin=this.trialOrigin;if(!origin||origin.origin==='shop')return;
    if(useGame.getState().screen==='play')this.quit();
    useGame.getState().set({screen:'team',teamReturn:{id:origin.id,slot:origin.slot,...(origin.album?{album:origin.album}:{})},shopReturn:null,practiceSummary:null,paused:false,pauseReason:null});
  }
  returnToShop():void{
    const origin=this.trialOrigin;if(origin?.origin!=='shop')return;
    if(useGame.getState().screen==='play')this.quit();
    useGame.getState().set({screen:'shop',shopReturn:origin.id,teamReturn:null,practiceSummary:null,paused:false,pauseReason:null});
  }
  get canReturnToResult():boolean{
    const g=useGame.getState(),f=this.flow;
    return !!this.reviewedMatch&&((g.screen==='play'&&f?.kind==='practice'&&!!f.s.returnToResult)||(g.screen==='practiceSummary'&&!!g.practiceSummary?.scenario.returnToResult));
  }
  returnToResult():void{
    const review=this.reviewedMatch;if(!review||!this.canReturnToResult)return;
    if(useGame.getState().screen==='play')this.quit();
    this.reviewedMatch=null;this.reviewedPracticeSummary=null;this.flow=review.flow;
    useGame.getState().set({screen:'result',result:review.result,practiceSummary:null,paused:false,pauseReason:null});
  }
  /** A completed CPU result has already switched to the background demo.
   * Leaving the result must release its replay/rematch state so menu showcases
   * can run again, without constructing a second demo or deleting history. */
  leaveCpuResult(destination:'title'|'stats'):void{
    const g=useGame.getState(),f=this.flow,r=g.result;
    if(g.screen!=='result'||f?.kind!=='match'||!r)return;
    if(this.stage==='menu')this.flow=null;
    else this.quit();
    g.set({screen:destination,...(destination==='stats'&&(r.mode==='shooter'||r.mode==='keeper')?{statsRole:r.mode}:{})});
  }
  private get alternativeSoloConfig() { const f=this.flow;return f?.kind==='match'&&useGame.getState().screen==='result'?switchSoloConfig(f.cfg):null; }
  get nextSoloRole():Role|null { return this.alternativeSoloConfig?.mode??null; }
  switchSoloRole():void { const cfg=this.alternativeSoloConfig;if(cfg)this.startMatch(cfg); }
  private get soloRematchPlan(){
    const f=this.flow,g=useGame.getState();
    if(f?.kind!=='match'||g.screen!=='result'||g.graphicsLost)return null;
    return soloRematch(f.cfg,f.kicks,membersOf(useClub.getState().profile.squad));
  }
  get canRematchSolo():boolean{return this.soloRematchPlan!==null;}
  rematchSolo():void{const f=this.flow,plan=this.soloRematchPlan;if(f?.kind==='match'&&plan)this.beginMatch(f.cfg,plan);}
  restart(): void { const f = this.flow; if (f?.kind === 'duel'||this.practiceSetComplete||useGame.getState().graphicsLost) return; if (f?.kind === 'match') { if (f.cfg.cup !== undefined) this.startCup(); else this.startMatch({ ...f.cfg }); } else { if(f?.kind==='practice'&&f.setTrack)f.setTrack.eligible=false;if(f?.kind==='practice'&&!this.sim?.result){f.recordStreak=0;f.previousRecordKey=null;if(f.tourLap)f.tourLap.eligible=false;} useGame.getState().set({ paused: false,pauseReason:null, screen: 'play' }); this.nextKick(); } }
  /** The game keeps quiet while a video or a store's window is in front. */
  async quietly<T>(f: () => Promise<T>): Promise<T> { this.audio.suspend(); try { return await f(); } finally { this.audio.resume(); } }
  /** Losing a renderer must not cost an offline kick. Restoration deliberately
   * leaves the game paused so a player can read the scene before resuming. */
  graphicsChanged(lost:boolean):void {
    const g=useGame.getState();
    if(g.graphicsLost===lost)return;
    g.set({graphicsLost:lost});
    if(lost&&g.screen==='freeKickPractice')this.interruptFreeKickPractice();
    if(lost&&g.screen==='headerPractice')this.interruptHeaderPractice();
    if(lost&&g.screen==='play'&&this.flow?.kind!=='duel'&&!g.paused)this.pause('graphics');
  }
  pause(reason:'controller'|'graphics'|null=null): void { if (this.stage === 'menu' || this.stage === 'show') return; this.hub.suspended = true; useGame.getState().set({ paused: true,pauseReason:reason }); this.audio.rest(true); }
  resume(): void { if(useGame.getState().graphicsLost&&this.flow?.kind!=='duel')return;this.hub.suspended = false; useGame.getState().set({ paused: false,pauseReason:null }); this.audio.rest(false); this.last = performance.now(); this.acc = 0; }
  quit(): void { this.disposeCorner();this.headerDrill=null;this.headerTape=null;this.headerPlayback=null;this.headerAcc=0;this.seekRequest=null;this.reviewedMatch=null;this.reviewedPracticeSummary=null;if (this.flow?.kind === 'tutorial'&&!this.flow.single) this.saveSettings({ tutorialDone: true }); if (this.flow?.kind === 'duel') { this.flow.link.leave(); setTimeout(() => void this.club.connect(), 600); /* what walking out has cost */ } this.flow = null; this.audio.setSlow(false); this.audio.calm(); useGame.getState().set({ duel: null }); useGame.getState().set({ screen: 'title', paused: false,pauseReason:null,headerHud:null,headerTimeline:null,teamReturn:null,shopReturn:null }); this.demo(); }
  skip(): void {
    if (useGame.getState().paused) return;
    // The first stage tap in a clean replay brings the analysis controls back, rather than replacing the kick.
    if(this.flow?.kind==='practice'&&this.stage==='replay'&&useGame.getState().hud.reviewHidden){this.practiceToggleControls();return;}
    if (this.stage === 'intro' && this.stageT > 0.35) { this.stageT = 99; return; }
    if (this.stage === 'replay') this.advance(); else if (this.stage === 'after' && this.stageT > 0.55) this.afterResult(true);
  }
  saveSettings(p: Partial<ReturnType<typeof useGame.getState>['settings']>): void {
    const g = useGame.getState(), s = { ...g.settings, ...p }; g.set({ settings: s }); void this.storage.saveSettings(s);
    this.audio.volumes(s); this.hub.sensitivity = s.sensitivity;
  }
  /** The renderer's quality tier is fixed when it is constructed. Only reload from settings, once writes are safe. */
  async restartWithQuality(): Promise<boolean> {
    const safe = () => { const g = useGame.getState(); return g.screen === 'settings' && (!g.duel || g.duel.phase === 'over' || g.duel.phase === 'failed'); };
    const snapshot = useGame.getState().settings;
    if (!safe() || snapshot.quality === this.qualityAtBoot || !await this.storage.flushForRestart(snapshot)) return false;
    if (!safe() || useGame.getState().settings !== snapshot) return false;
    const url = new URL(location.href);
    url.searchParams.delete('quality'); // don't let the diagnostic URL override a deliberate selection
    if (url.href === location.href) location.reload(); else location.replace(url.href);
    return true;
  }
  async clearRecords(): Promise<boolean> { const ok = await this.storage.clearKicks(); useGame.getState().set({ records: this.storage.all() }); return ok; }
  setSeed(n: number): void { this.seed = n >>> 0; }
  /** Test hook: hold the simulation at time t. */
  freeze(t: number | null): void { this.frozenAt = t; }

  run(): void { this.last = performance.now(); const tick = (now: number) => { this.raf = requestAnimationFrame(tick); this.frame(now); }; this.raf = requestAnimationFrame(tick); }
  stop(): void { cancelAnimationFrame(this.raf); }

  // ---- kicks ------------------------------------------------------------
  private rand(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  private demo(keepMatchChat=false): void {
    if(!keepMatchChat)this.clearReactions();
    this.scenario = null; this.stage = 'menu'; this.restedMenu = null; this.view.only(null); this.showing = null; this.lead = null; this.merge = 1; this.weather();
    this.build(null, SHOOTERS[Math.floor(this.rand() * SHOOTERS.length)]!, KEEPERS[Math.floor(this.rand() * KEEPERS.length)]!, DIFFICULTIES.world, 'world', 0);
    this.hub.suspended = false; this.hub.enabled = false; this.audio.rest(false); this.audio.setTension(0.12); this.audio.sing(0); this.view.excite(0.08); this.scale = 1;
  }

  private nextKick(): void {
    const f = this.flow, g = useGame.getState(); if (!f || f.kind === 'duel'||this.practiceSetComplete) return;
    // The home screen may still be showing one card alone, with the ball put away; its own clean-up comes too late to undo that.
    this.view.only(null); this.showing = null;
    const repeated=this.retryPractice;
    const s = f.kind === 'match' ? this.matchKick(f) : this.stagedKick(f.kind === 'tutorial' ? COURSES[f.course][f.step]! : f.s, f.kind === 'tutorial' ? f : null);
    if(f.kind==='practice'){
      const k=this.sim!.o;
      f.recordKey=repeated?null:keyForPractice(f.s,k.shooter.id,k.keeper.id,k.playerFoot,g.settings.aid);
      if(f.setTrack)f.setTrack=observeSetComparison(f.setTrack,f.recordKey,repeated);
      if(f.recordKey!==f.previousRecordKey)f.recordStreak=0;
      if(f.tourLap)f.tourLap=trackTourKick(f.tourLap,keyForTour(f.s,k.shooter.id,k.keeper.id,k.playerFoot,g.settings.aid),repeated);
    }
    const preferred=f.kind==='practice'?practiceTechnique(f.s,g.settings.technique,this.sim!.o.skill?.shooter?.signature??null,f.chosenTechnique):g.settings.technique;
    this.hub.reset(s.human ?? 'none'); this.intent.reset(); this.impact = 0; this.hub.enabled = false; this.hub.sensitivity = g.settings.sensitivity; this.hub.foot = this.sim!.o.playerFoot; this.hub.kind = preferred;
    this.pace = 1; this.focused = false;
    this.stage = 'intro'; this.stageT = 0; this.audio.setSlow(false); this.audio.rest(false);
    const met = f.kind === 'match' && (!f.cfg.survival || f.kicks.length === 0) && s.hud.opponent !== this.metId; this.metId = s.hud.opponent ?? ''; this.introFor = met ? CARD : INTRO;
    this.expect(s.pressure); this.view.excite(0.12 + s.pressure * 0.12);
    const targetDrill = f.kind === 'practice' && f.s.human === 'shooter' && !f.s.releaseDrill && f.s.targetZone !== undefined ? {zone: f.s.targetZone, hit: null} : null;
    const readDrill=f.kind==='practice'&&f.s.human==='keeper'&&f.s.readDrill?{result:null}:null;
    const baitDrill=f.kind==='practice'&&f.s.human==='keeper'&&f.s.baitDrill?{grade:null}:null;
    const releaseDrill=f.kind==='practice'&&f.s.human==='shooter'&&f.s.releaseDrill?{grade:null}:null;
    g.patchHud({ practice: f.kind === 'practice' ? f.progress : null, practiceLimit:f.kind==='practice'&&!f.tour?f.s.limit??null:null,keeperPracticeZone:f.kind==='practice'?f.s.keeperZone??null:null,trialCard:f.kind==='practice'?f.s.trialCard??null:null, practiceRecordNew:false, tourRecord:f.kind==='practice'&&f.tourLap?.key?{best:practiceBest(g.settings.practiceRecords,f.tourLap.key),eligible:f.tourLap.eligible,newBest:false}:null, practiceRecord:f.kind==='practice'&&f.recordKey?practiceBest(g.settings.practiceRecords,f.recordKey):null, practicePace:f.kind==='practice'?{current:f.s.scale,next:null}:null, targetTour:f.kind==='practice'?f.tour:null, targetDrill, readDrill, baitDrill, releaseDrill, suddenOnly:f.kind==='match'&&!!f.cfg.suddenOnly, outcome: null, reason: null, speed: null, reaction: null, timing: null, replay: false, intro: true, hint: null, choosing: false, canFeint: false, card: met, signature: false,signatureTechnique:s.human==='shooter'?this.sim!.o.skill?.shooter?.signature??null:null, device: this.hub.device, keys: keysOf(this.hub.device), technique: s.human === 'shooter' ? preferred : this.sim!.technique, form: this.sim!.form, ...s.hud });
  }

  private matchKick(f: Extract<Flow, { kind: 'match' }>): { human: Role; pressure: number; hud: Partial<Hud> } {
    const { cfg } = f, so = f.shootout, human: Role = so ? (nextTeam(so) === 'you' ? 'shooter' : 'keeper') : cfg.mode === 'keeper' ? 'keeper' : 'shooter';
    const n0 = so ? 0 : f.kicks.length, at = (list: readonly string[], i: number) => list[i % list.length]!;
    // Without a fixed opponent every kick of a series brings somebody new; in a shootout their keeper stays and the takers rotate.
    const fixed = cfg.cup === undefined ? cfg.opponent : null;
    const keeper = goalieProfile(fixed && cfg.mode !== 'keeper' ? fixed : at(f.keepers, n0)), shooter = takerProfile(so ? at(f.takers, Math.floor(so.kicks.length / 2)) : fixed && cfg.mode === 'keeper' ? fixed : at(f.takers, n0));
    const stake = so ? stakes(so) : null, pressure = stake === 'must' ? 1 : stake === 'win' ? 0.7 : so && isSuddenDeath(so) ? 0.8 : 0;
    this.scenario = null; this.scale = 1;
    const { squad, owned } = f.playerLineup, daily = cfg.daily === undefined ? null : dailyChallenge(cfg.daily);
    const mineId = daily || cfg.survival ? (human === 'keeper' ? 'mizuno' : 'aoi') : human === 'keeper' ? squad.keeper : takerAt({ squad }, so ? kicksOf(so, 'you').length : f.kicks.length);
    const mine = cardOf(mineId)!, level = daily || cfg.survival ? 1 : owned[mineId] ?? 1;
    f.playerCard={id:mineId,level};
    this.build(human, human === 'shooter' ? takerProfile(mineId) : shooter, human === 'keeper' ? goalieProfile(mineId) : keeper, DIFFICULTIES[cfg.difficulty], cfg.difficulty, pressure, mine.kind === 'taker' ? { shooter: takerSkill(mine, level) } : { keeper: goalieSkill(mine, level) }, daily?.seeds[n0]);
    const youK = so ? kicksOf(so, 'you') : f.kicks.map((k) => k.success), n = so ? Math.floor(so.kicks.length / 2) + 1 : f.kicks.length + 1;
    const label: Key | null = cfg.dailyArchive?'dailyArchive':cfg.survival ? (human==='keeper'?'survivalKeeperT':'survivalT') : !stake ? (so && isSuddenDeath(so) ? 'sudden' : null) : human === 'shooter' ? (stake === 'win' ? 'win' : 'must') : stake === 'must' ? 'saveWin' : 'saveMust';
    return { human, pressure, hud: { mode: cfg.mode, daily: !!daily,survival:!!cfg.survival, role: human, difficulty: cfg.difficulty, opponent: (human === 'shooter' ? keeper : shooter).id, taker: human === 'shooter' ? mineId : shooter.id, goalie: human === 'keeper' ? mineId : keeper.id, foot: this.sim!.o.playerFoot, you: youK, cpu: so ? kicksOf(so, 'cpu') : [], kick: n, total: so ? Math.max(cfg.suddenOnly ? 1 : KICKS_EACH, n) : cfg.survival ? KICKS_EACH : daily ? DAILY_KICKS : soloLength(cfg.soloLength ?? SERIES), stake: label, tutorial: null, notice: null } };
  }

  private stagedKick(s: Scenario, at: { course: Course; step: number; single?:true } | null): { human: Role | null; pressure: number; hud: Partial<Hud> } {
    this.scenario = s; this.scale = s.scale;
    const trial=trialSkill(s),baseline=s.replaySetup,squad=useClub.getState().profile.squad;
    const previous=s.human==='keeper'?this.practiceOptions?.shooter.id:this.practiceOptions?.keeper.id;
    const mixed=s.mixedOpponent&&s.human&&!trial&&!baseline
      ?this.retryPractice&&previous?previous:mixedPracticeOpponent(s.human,s.difficulty,squad,previous??null,()=>this.rand()):null;
    const candidate = baseline?.shooter??(s.human === 'shooter'&&!trial ? takerProfile(squad.takers[0]!) : takerProfile(s.human==='keeper'&&mixed?mixed:s.shooter)),
      keeper = baseline?.keeper??(s.human === 'keeper'&&!trial ? goalieProfile(squad.keeper) : goalieProfile(s.human==='shooter'&&mixed?mixed:s.keeper));
    const shooter=s.human==='keeper'&&s.keeperZone!==undefined&&!trial&&!baseline?shooterForKeeperZone(candidate,s.keeperZone):candidate;
    // Standard drills isolate mechanics; a card trial uses the actual card skill.
    // A fresh preview is repeatable at the current or MAX level. The explicit
    // historical retry still owns its exact captured options, not this sequence.
    const seed=trial&&!baseline&&this.flow?.kind==='practice'?s.seeds?.[this.flow.progress.attempts]:undefined;
    this.build(s.human, shooter, keeper, baseline?.cfg??{ ...DIFFICULTIES[s.difficulty], ...s.patch }, s.difficulty, baseline?.pressure??0, baseline?.skill??trial??(s.human === 'shooter' ? { shooter: { ...PLAIN_SHOOTER, form: shooter.form, flair: flairOf(shooter.id) } } : {}),seed);
    return { human: s.human, pressure: 0, hud: { mode: at ? 'tutorial' : 'practice', daily: false,survival:false, role: s.view, difficulty: s.difficulty, opponent: (s.view === 'shooter' ? this.sim!.o.keeper : this.sim!.o.shooter).id, taker: null, goalie: null, foot: this.sim!.o.playerFoot, you: [], cpu: [], kick: 1, total: 0, stake: null, notice: null, tutorial: at && { course: at.course, step: at.step, done: false, watch: s.human === null,...(at.single?{single:true}:{}) } } };
  }

  private build(human: Role | null, shooter: ShooterProfile, keeper: KeeperProfile, cfg: DifficultyConfig, difficulty: Difficulty, pressure: number, skill: { shooter?: ShooterSkill; keeper?: KeeperSkill } = {}, fixedSeed?: number): void {
    const { settings } = useGame.getState();
    // The first kick is built before the controller leaves the menu. Distinguish
    // a playable survival kick from the non-interactive background demo by role.
    // Guided drills and fixed-seed daily challenges never learn from player history.
    const learned = this.scenario || fixedSeed !== undefined ? habits([])
      : human !== null && this.flow?.kind === 'match' && this.flow.cfg.survival ? habits(this.flow.kicks)
      : habitsForDifficulty(this.storage.all(),difficulty,human??undefined);
    this.world.reset(); this.view.resetBall(); this.view.cheer(null); this.buffer.clear(); this.acc = 0; this.calm();
    const seed=Math.floor(this.rand()*4294967296);
    const cpuRunUp=this.scenario?.mixedRunUp&&human==='keeper'?this.retryPractice&&this.practiceOptions?.cpuRunUp?this.practiceOptions.cpuRunUp:mixedPracticeRunUp(this.practiceOptions?.cpuRunUp??null,seed/4294967296):this.scenario?.cpuRunUp;
    const options: KickOptions = this.scenario?.replaySetup?{...this.scenario.replaySetup,world:this.world,seed}:{ world: this.world, cfg, seed, habits: learned, pressure, shooter, keeper, human, skill, playerFoot: practiceFoot(human,shooter.foot,settings.foot,this.scenario?.historicalFoot),
      ...(this.scenario ? { technique: this.scenario.technique ?? null, ...(this.scenario.runUp ? { runUp: this.scenario.runUp } : {}), cpuRunUp } : {}) };
    const practice = this.flow?.kind === 'practice';
    // Daily challenges and initial card trial sets use fixed seeds without history-driven adaptation.
    if (fixedSeed !== undefined) options.seed = fixedSeed;
    const tutorial = this.flow?.kind === 'tutorial' ? this.flow : null;
    this.sim = new KickSim(tutorial?.retry ?? (practice && this.retryPractice && this.practiceOptions ? this.practiceOptions : options));
    if (tutorial) delete tutorial.retry;
    if (practice) this.practiceOptions = this.sim.o; this.retryPractice = false;
    this.lead = null; this.merge = 1; this.dressed(this.sim.o.shooter, this.sim.o.keeper, human);
    this.snap(); this.snap();
  }

  /** Forgets the rebound of the last kick. */
  private calm(): void { this.looseAt = null; this.follow = 0; this.cut = Infinity; }

  /** Turns the camera after a ball that is on the loose, and decides when there is nothing left to see. */
  private watch(real: number): void {
    const s = this.sim!, w = this.world, out = s.phase === 'result' && s.result!.outcome !== 'goal';
    if (this.looseAt === null && this.stage !== 'menu' && !w.held && (w.touchedKeeper || w.touchedPost || (out && w.ball.pos.z < 0))) this.looseAt = s.t;
    if (this.stage === 'after' && this.cut === Infinity && this.stageT >= CLOSE_UP) {
      // Far from the goal it is as good as dead, however fast it still rolls.
      const { pos, vel } = w.ball, moving = out && this.looseAt !== null && Math.hypot(vel.x, vel.y, vel.z) > DEAD && pos.z < 13 && Math.abs(pos.x) < 9;
      if (!moving || this.stageT >= (this.flow?.kind === 'duel' ? WATCH_DUEL : WATCH)) this.cut = this.stageT;
    }
    const on = this.looseAt !== null && (this.stage !== 'replay' || this.replayT > this.looseAt);
    this.follow += ((on ? 1 : 0) - this.follow) * Math.min(1, real * 4.5);
  }

  /** Puts the two people of this kick on the pitch. `mine` keeps its colours when both come from the same club. */
  private dressed(shooter: ShooterProfile, keeper: KeeperProfile, mine: Role | null): void {
    const settings = useGame.getState().settings, style = settings.cup.best > 0 ? settings.kitStyle : 'original';
    this.view.setBallStyle(settings.cup.best > 0 ? settings.ballStyle : 'classic');
    const key = `${shooter.id}|${keeper.id}|${mine}|${style}`; if (key === this.specKey) return; this.specKey = key;
    const clash = shooter.club === keeper.club && !shooter.art && !keeper.art, club = (p: ShooterProfile | KeeperProfile, isKeeper: boolean) => clubOf(clash && mine && (mine === 'keeper') !== isKeeper ? (p.club === 'norte' ? 'kaze' : 'norte') : p.club);
    const spec = (p: ShooterProfile | KeeperProfile, isKeeper: boolean): CharacterSpec => {
      const c = club(p, isKeeper), base = p.art?.kit ?? (isKeeper ? c.keeper : c.outfield);
      const own = mine && (mine === 'keeper') === isKeeper, kit = own && style !== 'original' ? {...base,shirt:isKeeper?'#542354':style==='ice'?'#e1edf8':'#e77725',accent:isKeeper?'#fff4b0':'#142135'} : base;
      return { look: p.look, kit, number: p.number, name: p.name.en.split(' ').pop()!.toUpperCase(), sponsor: '', keeper: isKeeper, art: p.art };
    };
    // Two rows in the same colours would be one team: then the keeper's wear the other shirt.
    const [a, b] = [club(shooter, false), club(keeper, true)]; this.view.setPlayers(spec(shooter, false), spec(keeper, true), [a.outfield, (a.id === b.id ? clubOf(a.id === 'norte' ? 'kaze' : 'norte') : b).outfield]);
  }

  /** Remembers the state before a step for render interpolation. */
  private snap(): void { const s = this.sim!; copyPose(s.shooterPose, this.prevS); copyPose(s.keeperPose, this.prevK); Object.assign(this.prevBall, this.world.ball.pos); }

  // ---- frame --------------------------------------------------------------
  frame(now: number): void {
    const elapsed=now-this.last,real=Math.min(0.1,Math.max(0,elapsed/1000));this.last=now;
    const {paused,screen,graphicsLost}=useGame.getState(),reduced=this.reducedMotion?.matches??false;
    if(screen==='freeKickPractice'){this.freeKickFrame(real);return;}
    if(this.freeKickDrill){this.disposeFreeKick();useGame.getState().set({freeKickHud:null,freeKickTimeline:null});}
    const decorative=this.stage==='menu'&&screen!=='title'&&screen!=='boot'&&screen!=='play'&&screen!=='error'&&screen!=='headerPractice'&&!paused&&!graphicsLost&&!reduced&&this.view.tier!=='low';
    if(!decorative){this.menuDrawScreen=null;this.menuDrawDt=this.menuDrawReal=this.menuDrawCredit=0;}
    if(screen==='headerPractice'){this.headerFrame(real);return;}
    if(this.cornerStage)this.disposeCorner();
    const sample=this.frameMeter.observe(elapsed,!!this.sim&&screen==='play'&&!paused&&!graphicsLost&&this.stage==='live'&&(this.sim.phase==='runup'||this.sim.phase==='flight')&&(typeof document==='undefined'||!document.hidden));
    // Use the real, continuous gameplay interval, never the capped simulation
    // step or an interval that spans a menu/pause/background transition.
    if(sample!==null)this.view.sampleResolution(sample/1000);
    this.hub.suspended = paused; if (!this.sim || screen === 'error') return;
    if(graphicsLost&&screen==='play'&&!paused&&this.flow?.kind!=='duel'){this.pause('graphics');return;}
    if (paused && this.flow?.kind !== 'duel') {
      // Leave the last picture on the canvas. Menus and gamepad input stay
      // responsive, without simulating or submitting the 3D scene every frame.
      this.hub.poll(now);
      if (!graphicsLost&&this.view.needsDraw) {
        if (this.stage === 'replay') this.playReplay(0);
        else this.render(0, 0);
      }
      return;
    }
    if(this.stage==='replay'&&this.flow?.kind==='practice'&&this.reviewPaused) {
      // Examining a single recorded pose should not consume a full frame's
      // worth of GPU time until the scrubber, camera or canvas actually changes.
      this.hub.poll(now);
      const shake=this.shakeEnabled,at=this.replayT,angle=this.reviewAngle,marks=replayShowsMarks(useGame.getState().hud),old=this.restedReview;
      if(!old||old.at!==at||old.angle!==angle||old.shake!==shake||old.marks!==marks||this.view.needsDraw){
        this.restedReview={at,angle,shake,marks};this.playReplay(0);
      }
      return;
    }
    this.restedReview=null;
    // Honor the system's motion preference for decorative scenes at every quality.
    // Live play and purposeful replay never freeze. Low quality also rests menu
    // backgrounds (except the animated title) for responsiveness and battery life.
    const restMenu=this.stage==='menu'&&screen!=='boot'&&screen!=='play'&&(reduced||(this.view.tier==='low'&&screen!=='title'));
    const restShow=reduced&&this.stage==='show'&&screen!=='play';
    if (restMenu||restShow) {
      this.hub.poll(now);
      const shake=this.shakeEnabled;
      // Apply camera preferences (including live OS reduced-motion changes)
      // immediately without restarting background physics.
      const redraw = this.restedMenu !== screen || this.restedShake !== shake || this.view.needsDraw;
      this.restedMenu = screen; this.restedShake = shake;
      if (redraw) this.render(0, 0);
      return;
    }
    this.restedMenu = null; this.restedShake = null;
    this.hub.poll(now);
    // The input poll can pause an offline kick (Start or controller loss).
    // Do not consume even one extra simulation step after that decision.
    if(useGame.getState().paused&&this.flow?.kind!=='duel')return;
    this.time += real; this.stageT += real;
    if (this.reply && this.time >= this.reply.due) { this.stamp(1, this.reply.i); this.reply = null; }
    if (this.flow?.kind === 'duel') {
      if (this.stage !== 'menu') { this.duelFrame(this.flow, now, real); return; }
      this.watchLine(this.flow);
    }
    if (this.stage === 'show') { this.showFrame(real); return; }
    this.focus(real);
    if (this.stage === 'intro' && this.stageT >= this.introFor) this.goLive();
    if (this.stage === 'replay') { this.playReplay(real); return; }
    if (this.stage !== 'intro') this.simulate(now, real);
    if (this.stage === 'after' && this.stageT >= this.cut + (AFTER - CLOSE_UP)) this.afterResult(false);
    // Leave live simulation, audio, input polling and the title/card showcase
    // at their existing cadence. Only the decorative 3D submission behind a
    // normal menu is capped on medium/high. A resize or new menu draws now.
    if(decorative&&this.stage==='menu'&&useGame.getState().screen===screen){
      const first=this.menuDrawScreen!==screen;
      if(first){this.menuDrawScreen=screen;this.menuDrawDt=this.menuDrawReal=this.menuDrawCredit=0;}
      this.menuDrawDt+=real*this.pace;this.menuDrawReal+=real;this.menuDrawCredit+=real;
      const immediate=first||this.view.needsDraw;
      if(!immediate&&this.menuDrawCredit+1e-6<MENU_DRAW_INTERVAL)return;
      // Carry only the scheduling remainder, not another frame of animation.
      // This avoids falling to 20Hz when two nominal 60Hz callbacks are early.
      this.menuDrawCredit=immediate?0:Math.max(0,this.menuDrawCredit-MENU_DRAW_INTERVAL)%MENU_DRAW_INTERVAL;
      const dt=Math.min(.1,this.menuDrawDt),drawReal=Math.min(.1,this.menuDrawReal);
      this.menuDrawDt=this.menuDrawReal=0;this.render(dt,drawReal);
    }else{
      this.menuDrawScreen=null;this.menuDrawDt=this.menuDrawReal=this.menuDrawCredit=0;this.render(real*this.pace,real);
    }
  }

  /** What the person at this device does in the current kick. */
  private get role(): Role | null { const f = this.flow; if (f?.kind === 'duel') return this.stage === 'menu' ? null : f.link.client.shooting ? 'shooter' : 'keeper'; const h = this.sim!.o.human; return h === 'both' ? null : h; }

  /** The stands before a kick: songs behind the own taker, the more there is at stake the louder. */
  private expect(pressure: number): void { this.audio.calm(); this.audio.setTension(pressure > 0.5 ? 0.75 : 0.42); this.audio.sing(this.flow?.kind === 'tutorial' || this.flow?.kind === 'practice' ? 0 : pressure > 0.5 ? 1 : 0.65); }

  private goLive(): void {
    this.stage = 'live'; this.stageT = 0; this.hub.enabled = this.role !== null; this.audio.play('whistle', 0.9, 1, 0.2);
    const human = this.role; if (human === 'keeper' && (this.flow?.kind === 'match' || this.flow?.kind === 'duel')) this.audio.play('jeer', 0.55, 0.94 + this.rand() * 0.12, this.rand() - 0.5);
    useGame.getState().patchHud({ intro: false, card: false, hint: this.hint(), choosing: human === 'shooter' && (!this.scenario || !!this.scenario.choose), canFeint: false });
  }
  /** Slows time while the shooter waits for the keeper to move, and lets it run again with the flick. */
  private focus(real: number): void {
    const s = this.sim!, { aid } = useGame.getState().settings, slow = aid === 'off' ? 1 : aid === 'on' ? STRONG_FOCUS : s.o.cfg.focus;
    const on = this.stage === 'live' && s.o.human === 'shooter' && s.phase === 'runup' && !s.locked, want = on ? Math.min(this.scale, lerp(this.scale, slow, smooth(FOCUS_FROM, FOCUS_FULL, s.t))) : this.scale;
    this.pace = on || this.stage !== 'live' ? want : this.pace + (want - this.pace) * Math.min(1, real * 12);
    if (this.impact > 0) { this.impact -= real; this.pace = this.scale * IMPACT_PACE; }
    const deep = on && slow < 1 && s.t > FOCUS_FROM; if (deep !== this.focused) { this.focused = deep; this.audio.setSlow(deep); }
  }
  private hint(): Key | null {
    const s = this.sim!, d = ({ touch: 'Touch', mouse: 'Mouse', keyboard: 'Keyboard', gamepad: 'Gamepad' } as const)[this.hub.device];
    if (this.role === 'keeper') return s.keeper.dive ? null : performance.now() - this.intent.tooEarly < SAY ? 'hKeepEarly' : `hKeep${d}`;
    if (this.role === 'shooter') return s.phase === 'ready' ? `hShootStart${d}` : s.locked ? (s.result ? null : `k_${s.technique}`) : this.intent.plan ? 'hPlan' : !keysOf(this.hub.device) || (s.armed && s.t > -0.8) ? `hShoot${d}` : s.shooter.plan.deception.gaze || this.scenario ? 'hWatch' : 'hLookKeys';
    return null;
  }

  /** A fake step works from the first stride until just before the strike. */
  private get feintable(): boolean { const s = this.sim!; return this.role === 'keeper' && s.phase === 'runup' && s.t < FEINT_UNTIL && !s.keeper.dive && (!this.scenario || this.scenario.difficulty !== 'beginner'); }
  /** What the hands ask for, at the moment the kick is in. */
  private wanted(i: Asked, s: KickSim, now: number): Input {
    const { role } = this; this.hub.patient = s.phase === 'ready' || s.t < FINAL_FROM;
    return role === 'shooter' ? this.intent.shoot(i, s, this.hub) : role === 'keeper' ? this.intent.keep(i, s, now) : i;
  }

  private simulate(now: number, real: number): void {
    const s = this.sim!;
    this.acc += real * this.pace; s.rate = this.pace;
    let n = 0;
    while (this.acc >= DT && n < MAX_STEPS) {
      if (this.frozenAt !== null && s.t >= this.frozenAt && s.phase !== 'ready') { this.acc = 0; break; }
      this.acc -= DT; n++; this.snap();
      s.step(this.wanted(this.hub.sample(now - (this.acc / this.pace) * 1000), s, now));
      this.tape(s);
      this.react();
    }
    if (n === MAX_STEPS) this.acc = 0; // fell far behind: slow down instead of spiralling
    if (this.stage === 'live') {
      const g = useGame.getState(), h = this.hint(); if (h !== g.hud.hint) g.patchHud({ hint: h });
      const device = this.hub.device, keys = keysOf(device); if (keys !== g.hud.keys || device !== g.hud.device) g.patchHud({ keys, device });
      if (g.hud.choosing && s.phase !== 'ready') g.patchHud({ choosing: false });
      if (g.hud.canFeint !== this.feintable) g.patchHud({ canFeint: this.feintable });
    }
    this.heartbeat(real);
  }
  private tape(s: KickSim): void { this.odd = !this.odd; if (s.t < TAPE && (this.odd || s.events.length)) this.buffer.record(s); }
  private heartbeat(real: number): void {
    this.audio.hush(this.stage === 'live' && this.sim!.phase === 'runup');
    if (this.stage !== 'live' || this.sim!.o.pressure < 0.5) return;
    if ((this.heart -= real) <= 0) { this.audio.play('heart', 0.7); this.heart = 0.78; }
  }

  private react(): void {
    const s = this.sim!, a = this.audio, menu = this.stage === 'menu', v = menu ? 0.25 : 1, shake = this.shakeEnabled;
    for (const e of s.events) {
      if (e.type === 'step') a.play('step', 0.35 * v, 0.9 + this.rand() * 0.25, this.view.side(this.S));
      if (e.type === 'dive' && this.role === 'keeper' && !menu) { a.play('dive', 0.8); this.buzz(14); }
      if (e.type === 'kick') { this.ignite(s); this.view.turf(this.world.ball.pos, menu ? 6 : 14 + e.strength * 26, 1 + e.strength * 1.6); a.play('kick', (0.55 + e.strength * 0.5) * v, 1.1 - e.strength * 0.15, this.view.side(this.world.ball.pos)); if (shake && !menu) this.view.shake(0.012 * e.strength); this.buzz(18); }
      if (e.type === 'land') { a.play('land', 0.6 * v, 1, this.view.side(this.K)); const [x, , z] = s.keeperPose.root; this.view.turf({ x, y: 0.05, z }, 46, 2.1); if (shake && !menu && this.role === 'keeper') this.view.shake(0.01); }
      if (e.type === 'hit') {
        const g = Math.min(1, e.strength / 18) * v, { kind } = e.hit, pan = this.view.side(e.hit.pos);
        if (kind === 'ground') { if (e.strength > 1) a.play('ground', g * 0.8, 1, pan); } else a.play(kind, kind === 'net' ? g * 0.8 : Math.max(0.35 * v, g), 1, pan);
        if ((kind === 'post' || kind === 'glove') && !menu) { if (shake) this.view.shake(kind === 'post' ? 0.03 : 0.018); this.buzz(kind === 'post' ? 40 : 28); if (this.impact <= 0 && s.t > 0.2 && this.flow?.kind !== 'duel') this.impact = IMPACT; }
      }
      if (e.type === 'result' && this.flow?.kind !== 'duel') this.onResult();
    }
  }
  /** A signature kick leaves its trail. */
  private ignite(s: KickSim): void {
    // The automatic timeout strike is not a player's accepted signature kick. A CPU's actual decision still counts.
    if((s.o.human==='shooter'||s.o.human==='both')&&s.releaseAnalysis===null)return;
    const c = cardOf(s.o.shooter.id); if (c?.kind !== 'taker' || c.signature !== s.technique || s.o.skill?.shooter?.signature!==s.technique || this.stage === 'menu') return;
    useGame.getState().patchHud({ signature: true }); this.view.kickFx = c.fx; if (c.fx !== 'none') { this.view.sparks.burst(c.fx, this.world.ball.pos, 40, 2.4); this.audio.play('confirm', 0.5); }
  }
  private buzz(ms:number):void {
    const g=useGame.getState();
    if(!g.settings.haptics||g.paused||this.stage==='menu'||(typeof document!=='undefined'&&document.hidden))return;
    if(this.hub.device==='gamepad')this.hub.rumble(ms);else onHaptic(ms);
  }

  private onResult(): void {
    const s = this.sim!, r = s.result!, goal = r.outcome === 'goal';
    if (r.outcome === 'saved' && this.stage !== 'menu') { const k = cardOf(s.o.keeper.id); if (k && k.fx !== 'none' && this.role) this.view.sparks.burst(k.fx, this.world.ball.pos, 70, 3.2); }
    if (this.stage === 'menu') { this.stageT = 0; return; }
    const human = this.role, daily = human && this.flow?.kind === 'match' && this.flow.cfg.daily !== undefined;
    const survival=human&&this.flow?.kind==='match'&&this.flow.cfg.survival;
    const success = survival?survivalSuccess(human,r.outcome):daily ? dailySuccess(human, r.outcome) : human === 'keeper' ? r.outcome === 'saved' : goal;
    this.answer(r.outcome, gladFor(human, r.outcome));
    if (human && this.opposite === 'cpu') this.answerLater(cpuMood(!success, Math.random));
    this.view.cheer(goal ? 'taker' : r.outcome === 'saved' ? 'keeper' : null); this.view.excite(success || goal ? 1 : 0.35); this.audio.setTension(success ? 0.9 : 0.35);
    this.stage = 'after'; this.stageT = 0; this.cut = Infinity; this.hub.enabled = false; this.heart = 0;
    if (goal) { if (this.shakeEnabled) this.view.shake(0.022); this.buzz(70); }
    const g = useGame.getState();
    const reason = human ? s.explain(human)[0] ?? null : null;
    const reaction=human?s.reactionOf(human):null,speedKmh=Math.round(r.speed*3.6);
    const release=human==='shooter'?s.releaseAnalysis:null;
    const f = this.flow;
    const targetDrill = f?.kind === 'practice' && human === 'shooter' && !f.s.releaseDrill && f.s.targetZone !== undefined ? {zone:f.s.targetZone,hit:targetHit(r,f.s.targetZone)} : null;
    const readDrill=f?.kind==='practice'&&human==='keeper'&&f.s.readDrill?{result:readDrillVerdict(r,s.keeperBeforeContact)}:null;
    const baitDrill=f?.kind==='practice'&&human==='keeper'&&f.s.baitDrill?{grade:baitDrillVerdict(r)}:null;
    const releaseDrill=f?.kind==='practice'&&human==='shooter'&&f.s.releaseDrill?{grade:gradeRelease(release)}:null;
    let recordNew=f?.kind==='practice'&&!!g.hud.practiceRecordNew,tourNew=f?.kind==='practice'&&!!g.hud.tourRecord?.newBest;
    if (f?.kind === 'practice' && human && g.hud.outcome === null) {
      const achieved=baitDrill?baitDrill.grade==='baited':releaseDrill?releaseDrill.grade==='within':targetDrill?.hit??(readDrill?readDrill.result.verdict==='correct':success);
      f.progress=practiceAttempt(f.progress,achieved);
      f.byPace=paceAttempt(f.byPace,f.s.scale,achieved,reaction,human==='keeper'?r.outcome:undefined);
      if(f.s.mixedRunUp&&human==='keeper')f.byRunUp=runUpAttempt(f.byRunUp??[],s.runUp,f.s.scale,achieved);
      if(f.s.mixedOpponent)f.byOpponent=opponentAttempt(f.byOpponent??[],human==='keeper'?s.o.shooter.id:s.o.keeper.id,f.s.scale,achieved);
      const failure=practiceFailure({achieved,role:human,outcome:r.outcome,reason,release:releaseDrill?.grade,read:readDrill?.result.verdict,bait:baitDrill?.grade,target:!!targetDrill});
      f.recentResults=appendPracticeResult(f.recentResults??[],{attempt:f.progress.attempts,achieved,outcome:r.outcome,scale:f.s.scale,reactionMs:reaction,speedKmh,retrySetup:capturePracticeSetup(s.o),...(targetDrill?{retryTargetZone:targetDrill.zone}:{}),...(f.s.mixedOpponent?{opponentId:human==='keeper'?s.o.shooter.id:s.o.keeper.id}:{}),...(f.s.mixedRunUp?{runUp:s.runUp}:{}),...(human==='shooter'?{releaseBeforeMs:release?.beforeContactMs??null,...practiceKickTechnique(r.technique,release!==null,s.o.skill?.shooter?.signature??null)}:{}),...(failure?{failure}:{})});
      f.paceStreak=practicePaceStreak(f.paceStreak,achieved?'success':human==='keeper'&&!readDrill&&!baitDrill&&r.outcome!=='goal'?'neutral':'failure');
      const record=practiceRecordAttempt(g.settings.practiceRecords,f.previousRecordKey,f.recordStreak,f.recordKey,achieved);
      f.previousRecordKey=f.recordKey;f.recordStreak=record.streak;
      recordNew=record.records!==g.settings.practiceRecords;
      if(recordNew){f.recordImproved=true;this.saveSettings({practiceRecords:record.records});}
      if(f.tour){
        const wasDone=targetTourDone(f.tour);
        f.tour=recordTargetTour(f.tour,targetDrill?.hit===true);
        if(!wasDone&&targetTourDone(f.tour)&&f.tourLap){
          const previous=useGame.getState().settings.practiceRecords,next=recordTourBest(previous,f.tourLap,f.progress.attempts);
          tourNew=next!==previous;if(tourNew){f.recordImproved=true;this.saveSettings({practiceRecords:next});}
        }
      }
    }
    g.patchHud({ practice: f?.kind === 'practice' ? f.progress : null, practiceRecordNew:recordNew, tourRecord:f?.kind==='practice'&&f.tourLap?.key?{best:practiceBest(useGame.getState().settings.practiceRecords,f.tourLap.key),eligible:f.tourLap.eligible,newBest:tourNew}:null, practiceRecord:f?.kind==='practice'&&f.recordKey?practiceBest(useGame.getState().settings.practiceRecords,f.recordKey):null, practicePace:f?.kind==='practice'?{current:f.s.scale,next:this.practiceSetComplete||f.s.trialCard||(f.tour&&targetTourDone(f.tour))?null:nextPracticeSpeed(f.s.scale,f.paceStreak)}:null, targetTour:f?.kind==='practice'?f.tour:null, targetDrill, readDrill, baitDrill, releaseDrill, outcome: r.outcome, success, reason, speed: speedKmh, reaction, timing: human === 'shooter' ? r.timingErrorMs : null, hint: null, choosing: false, canFeint: false, technique: s.technique });
    if (f?.kind === 'match' && human) {
      const rec: KickRecord = { ...r, at: Date.now(), mode: f.cfg.mode, role: human, difficulty: f.cfg.difficulty, opponentId: human === 'shooter' ? s.o.keeper.id : s.o.shooter.id, success, ...(f.playerCard&&f.playerCard.id===(human==='shooter'?s.o.shooter.id:s.o.keeper.id)?{playerCard:{...f.playerCard}}:{}), ...(human==='keeper'?{keeperBeforeContact:s.keeperBeforeContact}:{releaseGrade:gradeRelease(release)}) };
      f.kicks.push({ ...rec, reason });
      f.setups.push(s.o);
      if (f.cfg.cup === undefined && f.cfg.daily === undefined && !f.cfg.survival && !f.cfg.suddenOnly) { void this.storage.addKick(rec); g.set({ records: this.storage.all() }); }
      if (f.shootout) {
        f.shootout = recordKick(f.shootout, goal);
        const winner = winnerOf(f.shootout);
        if (winner && f.cfg.cup !== undefined && f.cfg.cup === g.settings.cup.stage) this.saveSettings({cup:cupResult(g.settings.cup,winner === 'you')});
        g.patchHud({ you: kicksOf(f.shootout, 'you'), cpu: kicksOf(f.shootout, 'cpu') });
      } else g.patchHud({ you: f.kicks.map((k) => k.success) });
    }
    if (f?.kind === 'tutorial') {
      const step = COURSES[f.course][f.step]!,done=step.passed ? step.passed(s) : true;
      const progress=tutorialProgressAfter(g.settings.tutorialProgress,f.course,f.step,done);
      if(progress!==g.settings.tutorialProgress)this.saveSettings({tutorialProgress:progress});
      g.patchHud({ tutorial: { course: f.course, step: f.step, watch: human === null, done, ...(f.single?{single:true}:{}), ...(step.readDirection ? { readSide: readSide(r.target.x) } : {}) } });
    }
  }

  /** The home end cheers for the person playing; a goal for the others is a groan here and a cheer from the far corner. */
  private answer(outcome: Outcome, glad: boolean): void {
    this.audio.sing(0);
    for (const c of cuesFor(outcome, glad, () => this.rand())) this.audio.play(c.name, c.gain, c.pitch, c.pan, c.delay);
  }
  /** The last whistle, and what the stands think of the result. */
  private finalWhistle(lost: boolean): void {
    this.audio.calm(); this.audio.play('fulltime', 0.9);
    this.audio.play(lost ? 'groan' : 'cheer', 1, 1, 0, 0.6); if (!lost) this.audio.play('claps', 0.7, 1, 0, 1.8);
  }

  private wantsReplay(): boolean {
    const f = this.flow, mode = useGame.getState().settings.replay, r = this.sim!.result!;
    if (f?.kind !== 'match' || mode === 'off') return false;
    if (mode === 'all') return true;
    if (f.shootout && winnerOf(f.shootout)) return true;
    return r.outcome === 'saved' || r.outcome === 'post' || (r.outcome === 'goal' && Math.abs(r.crossing?.x ?? 0) > 2.7 && f.kicks.length % 2 === 0);
  }

  private afterResult(skipped: boolean): void {
    if (this.stage !== 'after') return;
    if (this.flow?.kind === 'practice') { if (skipped) this.practiceNext(); else this.stageT = -1e6; return; }
    if (!skipped && this.wantsReplay()) { this.stage = 'replay'; this.stageT = 0; this.replayT = Math.max(this.buffer.start, -0.62); this.angle = 'strike'; this.audio.setSlow(true, 2600); this.view.resetBall(); this.follow = 0; useGame.getState().patchHud({ replay: true }); return; }
    this.advance();
  }

  private advance(): void {
    const f = this.flow, g = useGame.getState(); this.audio.setSlow(false);
    if (f?.kind === 'tutorial') {
      // Interactive steps wait for a deliberate decision even on failure; the seed stays available for review/retry.
      if (!g.hud.tutorial?.watch) { this.stage = 'after'; this.stageT = -1e6; g.patchHud({ replay: false }); return; }
      this.nextKick(); return;
    }
    if (f?.kind === 'match') {
      const winner = f.shootout ? winnerOf(f.shootout) : null;
      const streak = f.cfg.survival ? f.kicks.map(k=>k.success) : null;
      if (winner || (!f.shootout && (streak ? survivalFinished(streak) : f.kicks.length >= (f.cfg.daily === undefined ? soloLength(f.cfg.soloLength ?? SERIES) : DAILY_KICKS)))) {
        let daily: {day:number;best:number;archive?:true}|undefined;
        if (f.cfg.daily !== undefined) {
          const results = f.kicks.map(k=>k.success);
          if(f.cfg.dailyArchive)daily={day:f.cfg.daily,best:results.filter(Boolean).length,archive:true};
          else {
            const updated = dailyBestAfter(g.settings.daily, f.cfg.daily, results);
            const history = dailyHistoryAfter(g.settings.dailyHistory, g.settings.daily, f.cfg.daily, results);
            const dailyStreak=dailyStreakAfter(g.settings.dailyStreak,g.settings.daily,g.settings.dailyHistory,f.cfg.daily,results);
            this.saveSettings({daily:updated,dailyHistory:history,dailyStreak});
            daily = {day:f.cfg.daily,best:updated.day===f.cfg.daily?updated.best:results.filter(Boolean).length};
          }
        }
        let survival: {score:number;best:number;newBest:boolean}|undefined;
        if (streak) {
          const key=f.cfg.mode==='keeper'?'survivalKeeperBest':'survivalBest';
          const best = survivalBestAfter(g.settings[key], streak);
          survival = {score:survivalScore(streak),best,newBest:best>g.settings[key]};
          this.saveSettings({[key]:best});
        }
        g.set({ screen: 'result', result: { daily, survival, ...(f.cfg.dare===undefined?{}:{dare:f.cfg.dare}), ...(f.rematch?{rematchPrevious:f.rematch.previous}:{}), suddenOnly:f.cfg.suddenOnly, cupStage: f.cfg.cup, mode: f.cfg.mode, won: f.shootout ? winner === 'you' : null, kicks: f.kicks, you: f.shootout ? kicksOf(f.shootout, 'you') : f.kicks.map((k) => k.success), cpu: f.shootout ? kicksOf(f.shootout, 'cpu') : [] } }); if (f.shootout && f.cfg.cup === undefined && f.cfg.daily === undefined && !f.cfg.survival && !f.cfg.suddenOnly) void this.club.cpuMatch();
        this.finalWhistle(winner === 'cpu'); this.demo(); return;
      }
    }
    if(f?.kind==='practice')this.practiceNext();else this.nextKick();
  }

  // ---- online match -----------------------------------------------------------
  private patchDuel(p: Partial<Duel>): void { const g = useGame.getState(); if (g.duel) g.set({ duel: { ...g.duel, ...p } }); }
  /** The one button of the game: a match for coins at the chosen place, or against the CPU when there is no connection. */
  play(maxStake?: number): void {
    const { settings } = useGame.getState(), { net, profile } = useClub.getState();
    if (net === 'offline'||net==='old') { this.startMatch({ mode: 'shootout', difficulty: settings.difficulty, opponent: null }); return; }
    const venue = affordable(profile.coins, settings.venue, profile.rookie); if (venue) void this.seek({ mode: 'ranked', venue: venue.id, maxStake: maxStake ?? (profile.rookie ? 0 : venue.stake) }); else this.quit();
  }
  /** Another match against the same person, if they want it too. */
  rematch(maxStake: number): void {
    const f=this.flow,d=useGame.getState().duel;
    if(f?.kind!=='duel'||duelRematchState(d)!=='ready'||!f.link.canSendRoom||!d?.match||d.again?.wants[d.match.seat])return;
    f.link.client.want(maxStake);
  }
  /** No rematch with somebody who was just reported or blocked. */
  leaveTable(): void { if (this.flow?.kind !== 'duel'||useGame.getState().duel?.tableClosed) return; this.cancelReactionReply();this.flow.link.leave(); this.patchDuel({ tableClosed:true,again: { wants: [false, false], open: false } }); }
  /** Looks for an opponent: ranked, or a friend with a code (empty = make one). */
  async seek(what: Seek): Promise<void> {
    const { mode } = what;
    const g = useGame.getState(); this.cancelSeek(); const request=(this.seekRequest={});
    g.set({ duel: { phase: 'seeking', mode, code: null, why: null, match: null, away: false, broken: false, tableClosed:false,again: null, result: null }, screen: 'lobby' });
    // Several requests can share the same sign-in promise. Only the latest one
    // may open a queue or report a connection error.
    let connected=false;
    try{connected=await this.club.connect();}catch{ /* treated as offline below */ }
    const current=useGame.getState();if(this.seekRequest!==request||current.screen!=='lobby'||current.duel?.phase!=='seeking')return;
    this.seekRequest=null;
    if(!connected||!this.club.token){this.failed(useClub.getState().net==='old'?'old':'offline');return;}
    const link = new DuelLink(this.world, this.club.token, (s) => {if(this.flow?.kind==='duel'&&this.flow.link===link)this.linked(s);}); link.client.onChange = (m) => this.heard(link, m);
    this.flow = { kind: 'duel', link, judged: -1, corrections: 0, n: -1 }; link.seek(what);
  }
  /** Said where the match was asked for: at home, or on the page for friends. */
  private failed(why: ApiError): void { if(why==='old')useClub.getState().set({net:'old'});this.patchDuel({ phase: 'failed', why }); if (useGame.getState().duel?.mode === 'ranked') useGame.getState().set({ screen: 'title' }); if (why === 'coins') void this.club.connect(); if (why === 'lost') void this.refreshLost(); }
  /** Coins and rating after a forced loss: the line may still be down, and the server books it about now. */
  private async refreshLost(): Promise<void> { for (let i = 0; i < 4; i++) { if (await this.club.connect().catch(() => false) && i > 0) return; await new Promise((r) => setTimeout(r, 4000)); } }
  /** The page is hidden or back: an open invitation has to know. */
  setAway(away: boolean): void { if (this.flow?.kind === 'duel') this.flow.link.setAway(away); }
  toLobby(): void { this.cancelSeek(); useGame.getState().set({ screen: 'lobby' }); if (useClub.getState().net !== 'online') void this.club.connect(); }
  sound(name: Parameters<GameAudio['play']>[0]): void { this.audio.play(name); }
  cancelSeek(): void { this.seekRequest=null;if (this.flow?.kind === 'duel') { this.flow.link.close(); this.flow = null; } useGame.getState().set({ duel: null }); if (this.stage !== 'menu') this.demo(); }

  // ---- reactions ------------------------------------------------------------
  private cancelReactionReply():void { this.reply=null; if(this.quickReply!==null)clearTimeout(this.quickReply);this.quickReply=null; }
  private clearReactions(): void {
    this.gestures.fill(null); this.cancelReactionReply(); this.stamped = -Infinity; useGame.getState().set({ emotes:[null,null] });
  }
  /** Who is across the pitch in the match being played. */
  private get opposite(): 'cpu' | 'person' | null {
    const f = this.flow, d = useGame.getState().duel;
    if (f?.kind === 'duel') {
      const m = f.link.client.match;
      if (!m || !duelTableAvailable(d) || f.link.broken || (this.stage === 'menu' && d?.phase !== 'versus' && !(d?.phase === 'over' && d.result?.reason === 'score' && d.mode !== 'weekly'))) return null;
      return m.cpu === null ? 'person' : 'cpu';
    }
    return f?.kind === 'match' && this.stage !== 'menu' && this.stage !== 'show' ? 'cpu' : null;
  }
  /** Online it shows when the server sends it back, as it does for the other one. */
  emote(i: number, preset?: EmotePreset): boolean {
    const to = this.opposite, now = performance.now(),d=useGame.getState().duel; if (!to || !validEmote(i,preset) || (preset==='goodGame'&&(this.flow?.kind!=='duel'||d?.phase!=='over')) || (preset==='rematch'&&d?.phase==='over'&&duelRematchState(d)!=='ready') || now-this.stamped < STAMP_GAP * 1000) return false;
    const f = this.flow; if (f?.kind === 'duel') { if (!f.link.emote(i,preset)) return false; } else this.stamp(0,i,preset);
    this.stamped = now;
    if (to === 'cpu') {
      // Sportsmanship acknowledges the match, not a rematch decision.
      const answer = preset === 'rematch' ? null : preset==='goodGame' ? (Math.random()<.7?4:null) : cpuAnswer(i,Math.random);
      if (this.stage === 'menu') {
        const d = useGame.getState().duel;
        this.cancelReactionReply();
        if (answer !== null) this.quickReply = setTimeout(() => { this.quickReply = null; const current=useGame.getState().duel; if (this.flow===f && current?.match===d?.match && current?.phase===d?.phase && duelTableAvailable(current)) this.stamp(1,answer,preset==='goodGame'?'goodGame':undefined); }, ANSWER*1000);
      } else this.answerLater(answer);
    }
    return true;
  }
  private answerLater(i: number | null): void { if (i !== null) this.reply = { i, due: this.time + ANSWER }; }
  private stamp(side: 0 | 1, i: number, preset?: EmotePreset): void {
    if (!validEmote(i,preset)) return;
    const g = useGame.getState(), e = [...g.emotes] as [Stamp | null, Stamp | null]; e[side] = { i, at: performance.now(), ...(preset ? {preset} : {}) }; g.set({ emotes: e });
    if (this.stage !== 'menu' && this.stage !== 'show' && preset === undefined) this.gestures[side] = { i, at: this.time, from: null, w: 0 };
    this.audio.play('tick', 0.7);
  }
  private isTaker(side: number): boolean { return (side === 0) === (this.role !== 'keeper'); }
  /** Lays the gestures over the two people about to be drawn. */
  private perform(s: KickSim, real: number): void {
    const free = s.phase === 'ready' || (this.stage === 'after' && this.stageT > SETTLE);
    this.gestures.forEach((was, side) => {
      if (!was) return; const taker = this.isTaker(side), body = taker ? this.outS : this.outK, g = (this.gestures[side] = stepGesture(was, this.time, real, free && canGesture(body)));
      if (!g || g.w <= 0 || g.from === null) return;
      lerpPose(body, reactionPose(g.i, this.time - g.from, body, this.acted), g.w, body);
      const who = taker ? this.view.shooter : this.view.keeper; if (who && (g.i === 2 || g.i === 3)) who.shout = Math.max(who.shout, g.w * 0.8);
    });
  }
  /** Whether the close-up is of the taker because somebody is reacting: you before the other one, so an answer does not take you out of the picture. */
  private get reacting(): boolean | null {
    const side = this.gestures.findIndex((g) => g && g.from !== null && !g.out);
    return side < 0 ? null : this.isTaker(side);
  }
  private linked(s: LinkState): void {
    if (s.at === 'seeking') this.patchDuel({ code: s.code }); else if (s.at === 'playing') this.patchDuel({ broken: false });
    else if (s.at === 'gone') { this.cancelReactionReply(); const a = useGame.getState().duel?.again; this.patchDuel({ broken:true,tableClosed:true,again: { wants: [false, false], ...a, open: false } }); }
    else { this.flow = null; useGame.getState().set({ screen: 'lobby' }); this.failed(s.why); if (this.stage !== 'menu') this.demo(); }
  }
  private heard(link: DuelLink, m: ServerMsg): void {
    const f = this.flow, g = useGame.getState(); if (f?.kind !== 'duel' || f.link !== link || g.duel?.tableClosed) return; const c = link.client;
    if (m.k === 'match') { if (g.duel?.match && !g.duel.result) this.patchDuel({ away: false }); else { this.clearReactions(); this.patchDuel({ match: c.match, phase: 'versus', result: null, again: null, away: false,tableClosed:false }); g.set({ screen: 'play', paused: false,pauseReason:null }); this.audio.play('confirm'); } }
    else if (m.k === 'kick' || (m.k === 'state' && m.spec && f.judged !== m.spec.n)) this.duelKick(f);
    else if (m.k === 'emote') { if(g.duel?.again?.why!=='left')this.stamp(m.seat === c.match?.seat ? 0 : 1, m.i, m.preset); }
    else if (m.k === 'again') { if(m.why==='left')this.cancelReactionReply();this.patchDuel({ again: m }); }
    else if (m.k === 'away') this.patchDuel({ away: c.awayUntil !== null, awayBy: c.awayUntil === null ? undefined : performance.now() + c.awayUntil - c.now() });
    else if (m.k === 'end') {
      // End may arrive before the next rendered frame, or after a reconnect.
      g.patchHud(c.scoreRows());
      this.patchDuel({ away: false, result: { won: m.winner === c.seat, reason: m.reason, reward: m.reward, weeklyScore: m.weeklyScore } });
      this.duelOver();
    }
  }
  private duelKick(f: Extract<Flow, { kind: 'duel' }>): void {
    const c = f.link.client, sim = c.sim!, spec = c.spec!, first = this.stage === 'menu', role: Role = c.shooting ? 'shooter' : 'keeper', { you, cpu: them } = c.scoreRows();
    if (first) { this.clearReactions(); this.weather(); }
    this.sim = sim; this.scenario = null; this.scale = 1; this.pace = 1; this.focused = false; this.merge = 1; this.lead = null; f.corrections = c.kick!.corrections; f.judged = -1;
    this.view.resetBall(); this.view.cheer(null); this.view.only(null); this.buffer.clear(); this.calm(); this.dressed(sim.o.shooter, sim.o.keeper, role); this.snap(); this.snap();
    const { plan } = this.intent, same = !first && spec.n === f.n; f.n = spec.n; // the line was down for a moment: what was chosen stays chosen
    this.hub.reset(role); this.intent.reset(); if (same) this.intent.plan = plan; this.impact = 0; this.asked = null; this.hub.enabled = false; this.hub.foot = sim.o.playerFoot; this.hub.sensitivity = useGame.getState().settings.sensitivity; this.hub.kind = useGame.getState().settings.technique;
    this.stage = 'intro'; this.stageT = 0; this.audio.setSlow(false); this.expect(spec.pressure); this.view.excite(0.12 + spec.pressure * 0.12); this.patchDuel({ phase: 'playing' });
    const mine = c.shooting, stake: Key | null = spec.pressure === 0.8 ? 'sudden' : spec.pressure === 1 ? (mine ? 'must' : 'saveWin') : spec.pressure === 0.7 ? (mine ? 'win' : 'saveMust') : null;
    useGame.getState().patchHud({ mode: 'duel', daily: false, role, difficulty: 'pro', opponent: (mine ? sim.o.keeper : sim.o.shooter).id, taker: sim.o.shooter.id, goalie: sim.o.keeper.id, foot: sim.o.playerFoot, you, cpu: them, kick: Math.floor(c.scored.length / 2) + 1, total: Math.max(KICKS_EACH, Math.floor(c.scored.length / 2) + 1), stake, outcome: null, reason: null, speed: null, reaction: null, timing: null, replay: false, intro: true, hint: null, choosing: false, canFeint: false, card: false, signature: false,signatureTechnique:mine?sim.o.skill?.shooter?.signature??null:null, notice: null, tutorial: null, device: this.hub.device, keys: keysOf(this.hub.device), form: sim.form, technique: useGame.getState().settings.technique });
  }

  private watchLine(f: Extract<Flow, { kind: 'duel' }>): void {
    const d = useGame.getState().duel, by = f.link.deadline ?? undefined;
    if (d && !d.tableClosed && (f.link.broken !== d.broken || by !== d.brokenBy)) this.patchDuel({ broken: f.link.broken, brokenBy: by });
  }
  private duelFrame(f: Extract<Flow, { kind: 'duel' }>, now: number, real: number): void {
    const c = f.link.client, g = useGame.getState();
    this.watchLine(f);
    if (this.stage === 'intro' && c.spec && c.now() >= c.spec.opens) this.goLive();
    this.duelInput(c, now);
    c.advance(real, (s) => { this.tape(s); this.react(); }, (s) => { this.sim = s; this.snap(); });
    const s = c.sim; if (!s) { this.render(0, real); return; }
    if (s !== this.sim || c.kick!.corrections !== f.corrections) { // the past was corrected, or the run-up begins
      copyPose(this.outS, this.wasS); copyPose(this.outK, this.wasK); this.merge = 0; f.corrections = c.kick!.corrections; this.sim = s; this.snap();
    }
    this.pace = c.go ? paceAt(s.t) : 1; this.acc = c.between * DT;
    const deep = this.pace < 0.8 && this.stage === 'live'; if (deep !== this.focused) { this.focused = deep; this.audio.setSlow(deep); }
    const at = c.verdict ? c.tracked(s.t) : null, was = this.lead;
    // When the server's path ends, the ball goes on from where it is shown and the difference melts away.
    this.lead = at ? { off: was?.off ?? vec(), at, w: Math.min(1, (was?.w ?? 0) + real / 0.12) } : was && was.w > 0 ? { off: was.off, at: null, w: was.w - real / 0.3 } : null;
    if (this.stage === 'live') {
      const h = this.hint(); if (h !== g.hud.hint) g.patchHud({ hint: h }); const device = this.hub.device, keys = keysOf(device); if (keys !== g.hud.keys || device !== g.hud.device) g.patchHud({ keys, device });
      if (g.hud.choosing && c.go) g.patchHud({ choosing: false }); const can = this.feintable && c.elapsed > 0; if (g.hud.canFeint !== can) g.patchHud({ canFeint: can });
    }
    if (s.result && c.verdict && f.judged !== c.spec!.n) { f.judged = c.spec!.n; s.result.outcome = c.verdict.outcome; this.onResult(); g.patchHud(c.scoreRows()); }
    this.heartbeat(real); this.render(real * this.pace, real);
  }
  private duelInput(c: DuelLink['client'], now: number): void {
    if (this.stage !== 'live' || !c.sim) return; const s = c.sim, i = this.wanted(this.hub.sample(now), s, now);
    if (c.shooting) {
      // Asked again until the server answers: the first request may get lost, or come a moment too soon.
      if (i.start) this.asked = 0; if (this.asked !== null && !c.go && now - this.asked > ASK_AGAIN) { this.asked = now; c.start(); }
      if (i.look && c.go && s.t < -0.45 && !s.shooter.plan.deception.gaze) c.act({ k: 'look', dir: i.look });
      // A slow frame may jump over the last moment: whoever had chosen by then, or was still drawing, gets that kick and not a wild one.
      const missed = s.locked && !s.chosen && s.t < STILL; if (!c.go || !(s.armed || missed)) return;
      const shot = i.shot ?? (missed || s.t >= LAST_RELEASE - 0.012 ? i.pending?.() ?? this.intent.plan : null); if (shot) c.act({ k: 'shot', shot });
    } else { if (i.feint && c.go && !s.keeper.dive && s.t < -0.2) c.act({ k: 'feint', dir: i.feint }); if (i.dive && c.go && !s.keeper.dive) c.act({ k: 'dive', x: i.dive.x, y: i.dive.y }); }
  }
  private duelOver(): void {
    const f = this.flow; if (f?.kind !== 'duel') return;
    this.hub.reset('none'); this.hub.enabled = false; this.intent.reset(); const won = !!useGame.getState().duel?.result?.won; this.patchDuel({ phase: 'over' }); useGame.getState().set({ screen: 'result', result: null, paused: false,pauseReason:null });
    this.audio.setSlow(false); this.finalWhistle(!won); this.demo(); void this.club.connect();
  }

  // ---- a card in person ---------------------------------------------------------
  /** Shows one character on the pitch behind the menus; null returns to the usual scene. */
  showcase(id: string | null,max=false): void {
    if (this.flow || this.showing === id&&this.showingMax===max) return; if (id === null) { if (this.stage === 'show') this.demo(); return; }
    const c = cardOf(id); if (!c) return; this.showing = id; this.showingMax=max; this.stage = 'show'; this.stageT = 0; this.restedMenu=null; this.restedShake=null; this.world.reset(); this.view.resetBall(); this.merge = 1; this.lead = null; this.scenario = null;
    this.sim = new KickSim({ world: this.world, cfg: DIFFICULTIES.world, seed: 5, habits: habits([]), pressure: 0, shooter: c.kind === 'taker' ? c.profile : SHOOTERS[0]!, keeper: c.kind === 'keeper' ? c.profile : KEEPERS[0]!, human: null, playerFoot: 'right', hold: true });
    this.dressed(this.sim.o.shooter, this.sim.o.keeper, null); this.view.only(c.kind === 'taker' ? 'shooter' : 'keeper'); this.view.maxShowcase(max); this.snap(); this.snap(); if (!this.reducedMotion?.matches && (max||c.fx !== 'none' && c.rarity >= 4)) this.view.sparks.burst(max?'gold':c.fx, { x: 0, y: 1.1, z: c.kind === 'taker' ? 13 : 0.4 }, max&&this.view.tier==='low'?28:90, 4);
  }
  private showFrame(real: number): void {
    const s = this.sim!, c = cardOf(this.showing ?? '') as TakerCard | KeeperCard | undefined; this.acc += real;
    while (this.acc >= DT) { this.acc -= DT; this.snap(); s.step(idleInput()); }
    if (this.stageT > 1.1) (c?.kind === 'keeper' ? s.keeper : s.shooter).setMood('celebrate');
    if (this.stageT > 6.5) { const id = this.showing; this.showing = null; this.showcase(id,this.showingMax); return; }
    if (c && (c.rarity >= 4||this.showingMax)) this.view.sparks.aura(this.showingMax?'gold':c.fx, c.kind === 'keeper' ? this.K : this.S, this.showingMax&&this.view.tier==='low'?real*.35:real);
    this.render(real, real);
  }

  // ---- drawing ----------------------------------------------------------------
  private locate(): void { const p = this.outS.root, k = this.outK.root; this.S.x = p[0]; this.S.y = p[1]; this.S.z = p[2]; this.K.x = k[0]; this.K.y = k[1]; this.K.z = k[2]; }

  private render(dt: number, real: number): void {
    const s = this.sim!, { view } = this, k = this.stage === 'intro' ? 1 : Math.min(1, this.acc / DT), w = this.world.ball;
    lerpPose(this.prevS, s.shooterPose, k, this.outS); lerpPose(this.prevK, s.keeperPose, k, this.outK);
    copyBall(w, this.ball); lerpVec(this.prevBall, w.pos, k, this.ball.pos);
    if (this.merge < 1) { this.merge = Math.min(1, this.merge + real / 0.16); const m = smooth(0, 1, this.merge); lerpPose(this.wasS, this.outS, m, this.outS); lerpPose(this.wasK, this.outK, m, this.outK); }
    const { lead } = this;
    if (lead) { const { off, at, w: much } = lead, p = this.ball.pos; if (at) { off.x = at.x - p.x; off.y = at.y - p.y; off.z = at.z - p.z; } const m = clamp01(much); p.x += off.x * m; p.y += off.y * m; p.z += off.z * m; }
    this.locate(); this.watch(real); this.voices(s, this.stage === 'after' || this.stage === 'show' || this.stage === 'menu'); this.perform(s, real);
    view.pose(this.outS, this.outK, this.ball);
    const shake = this.shakeEnabled, hand = shake ? 1 : 0;
    const shot = this.shot(s); if (!shake) { shot.roll = 0; view.clearShake(); } this.marks(s);
    view.frame(shot, this.ball, dt, { netTouch: s.phase === 'flight' || s.phase === 'result', hand, real });
    if (this.stage === 'live') this.hud.draw(s, this.role, this.hub, view, { left: (LAST_RELEASE - s.t) / (LAST_RELEASE - FOCUS_FROM), aim: this.aim(s), time: this.time, coach: !keysOf(this.hub.device), targetZone: this.flow?.kind === 'practice' && this.role === 'shooter' ? this.scenario?.targetZone : undefined }); else this.hud.clear();
    if (this.stage === 'menu' && s.phase === 'result' && this.stageT > 4.5) this.demo(this.flow?.kind==='duel'&&useGame.getState().screen==='result');
  }

  /** Mouths: open with effort at the strike and in the dive, wide open for whoever celebrates. */
  private voices(s: KickSim, over: boolean): void {
    const { view } = this, d = s.keeper.dive, win = (m: string) => (over && m === 'celebrate' ? 1 : 0);
    if (view.shooter) view.shooter.shout = Math.max(win(s.shooter.mood), 0.34 * smooth(-0.12, -0.02, s.t) * (1 - smooth(0.2, 0.5, s.t)));
    if (view.keeper) view.keeper.shout = Math.max(win(s.keeper.mood), d ? 0.42 * smooth(d.launch, d.launch + 0.1, s.t) * (1 - smooth(d.land, d.land + 0.4, s.t)) : 0);
  }

  /** Where the kick goes as things stand: under the finger, planned, or decided. */
  private aim(s: KickSim): Aim | null {
    if (this.role !== 'shooter' || s.phase === 'result') return null;
    const drawn = this.hub.preview(), shot = s.locked ? (s.t < 0 && s.chosen ? { aim: s.aim, technique: s.technique } : null) : drawn ?? this.intent.plan;
    return shot && { at: shot.aim, name: translate(useGame.getState().lang, `k_${shot.technique}`), drawn: !s.locked && drawn !== null };
  }

  private shot(s: KickSim): Shot {
    const { view, S, K, ball } = this, a = view.aspect; let body = 1, shot: Shot;
    if (this.stage === 'menu') { shot = menuShot(this.time, a); if (view.shooter) view.shooter.opacity = smooth(2, 3, Math.hypot(S.x - shot.pos.x, S.z - shot.pos.z)); }
    else if (this.stage === 'after' && this.stageT > this.cut && (this.flow?.kind === 'match' || this.flow?.kind === 'duel')) { shot = heroShot(this.reacting ?? s.result!.outcome === 'goal', S, K, CLOSE_UP + this.stageT - this.cut, a); }
    else if (this.stage === 'show') shot = showShot(this.showing && cardOf(this.showing)?.kind === 'keeper' ? K : S, cardOf(this.showing ?? '')?.kind === 'keeper', this.time, a);
    else if ((this.scenario?.view ?? this.role) === 'keeper') { const ks = keeperShot(s.t, s.keeper.dive?.launch ?? null, S, K, ball.pos, a, s.keeper.cues); shot = followShot(ks, ball.pos, a, true, this.follow); body = Math.max(ks.body, smooth(0.2, 0.7, this.follow)); }
    else shot = followShot(shooterShot(s.shooter.plan.foot, s.t, ball.pos, a, 1 - smooth(0.05, 0.85, s.phase === 'ready' ? 0 : s.t - s.shooter.start), S), ball.pos, a, false, this.follow);
    const { cues, dive } = s.keeper; view.own.show = 1 - smooth(0, 0.5, body); view.own.lean = cues.shoulderLean; view.own.drop = cues.hipDrop; view.own.to = dive && dive.target;
    if (view.keeper) view.keeper.opacity = body; if (view.shooter && this.stage !== 'menu') view.shooter.opacity = 1;
    return shot;
  }

  private marks(s: KickSim): void {
    const m = this.scenario?.marks;
    if (!m || this.stage === 'menu' || s.phase === 'result') { this.view.clearMarks(); return; }
    this.view.mark(m, m === 'shooter' ? this.shooterMarks(s) : this.keeperMarks(s));
  }
  private shooterMarks(s: KickSim): Marker[] {
    const c = s.shooter.cues, vis = Math.abs(c.hipYaw) > 0.05 && s.t < 0.15;
    return [{ bone: 'hips', mode: 'arrow', on: vis }, { bone: s.shooter.plan.foot === 'right' ? 'footL' : 'footR', mode: 'ground', on: s.t > -0.21 && s.t < 0.15 }, { bone: 'head', mode: 'arrow', on: !!this.scenario?.gaze && s.t > -1.1 && s.t < -0.1, lie: true }];
  }
  private keeperMarks(s: KickSim): Marker[] {
    const c = s.keeper.cues, dir = c.weightShift > 0 ? 1 : -1, real = c.pushLegLoad > 0.15 && s.keeper.phase === 'load';
    return [{ bone: 'hips', mode: 'arrow', on: real, yaw: (dir * Math.PI) / 2 }, { bone: dir > 0 ? 'footL' : 'footR', mode: 'ground', on: real, yaw: (dir * Math.PI) / 2 }];
  }

  private playReplay(real: number): void {
    const { buffer, view } = this, s = this.sim!;let from=this.replayT;
    const practice = this.flow?.kind === 'practice';
    // The strike and the touch are slow; what the ball does after that runs nearly at its real pace.
    const loose = this.looseAt, pace = practice?this.reviewRate:loose !== null && from > loose ? lerp(REPLAY_SPEED, REBOUND_PACE, smooth(loose + 0.1, loose + 0.35, from)) : REPLAY_SPEED * (from > 0.02 ? 1.25 : 1);
    if(practice){
      const looping=this.reviewLoop&&this.practiceCanLoop;
      this.replayT=advancePracticeReplay(this.replayT,real,this.reviewRate,this.reviewPaused,buffer.end,looping?buffer.start:undefined);
      if(looping&&!this.reviewPaused&&from+real*this.reviewRate>=0){
        from=buffer.start;this.replayEffectsDirty=true;this.follow=0;view.clearShake();
      }
    }else this.replayT+=real*pace;
    if (practice && this.replayT >= buffer.end) { this.replayT = buffer.end; if (!this.reviewPaused) this.practiceToggle(); }
    const f = buffer.at(this.replayT), goal = s.result!.outcome === 'goal';
    if (!f || (!practice && this.replayT >= Math.min(buffer.end, loose === null ? 1.05 : Math.max(1.05, loose + REBOUND)))) { this.advance(); return; }
    if(practice&&this.replayEffectsDirty){view.restoreReplayEffects(replayNetPath(buffer,from));this.replayEffectsDirty=false;}
    const snd = buffer.soundBetween(from, this.replayT); if (snd === 'kick' || snd === 'post' || snd === 'glove') this.audio.play(snd, 0.9, 1, this.view.side(this.ball.pos));
    lerpPose(f.a.shooter, f.b.shooter, f.k, this.outS); lerpPose(f.a.keeper, f.b.keeper, f.k, this.outK); interpolateReplayBall(f.a.ball,f.b.ball,f.k,this.ball); this.locate();
    this.angle = practice ? this.reviewAngle : this.replayT < 0.05 ? 'strike' : goal ? 'net' : 'front';
    view.pose(this.outS, this.outK, this.ball); if (view.keeper) view.keeper.opacity = 1;
    const cue = f.k < .5 ? f.a : f.b;
    if(practice&&!replayShowsMarks(useGame.getState().hud))view.clearMarks();
    else if ((practice || this.flow?.kind === 'tutorial') && this.role === 'shooter') {
      const dir = cue.shift > 0 ? 1 : -1;
      view.mark('keeper',[{bone:'hips',mode:'arrow',on:cue.load,yaw:dir*Math.PI/2},{bone:dir>0?'footL':'footR',mode:'ground',on:cue.load,yaw:dir*Math.PI/2}]);
    } else if (this.replayT < .15) view.mark('shooter', [
      {bone:'hips',mode:'arrow',on:Math.abs(cue.hip)>.05},
      {bone:s.shooter.plan.foot==='right'?'footL':'footR',mode:'ground',on:Math.abs(cue.plant)>.05 && this.replayT>-.25}
    ]); else view.clearMarks();
    this.watch(real);
    if(practice&&this.reviewPaused)this.follow=this.looseAt!==null&&this.replayT>this.looseAt?1:0;
    const base = replayShot(this.angle, this.ball.pos, this.K, s.shooter.plan.foot, view.aspect);
    const replay = followShot(base, this.ball.pos, view.aspect, base.pos.z < 0, this.follow);
    if (!this.shakeEnabled||(practice&&this.reviewPaused)) { replay.roll = 0; view.clearShake(); }
    view.frame(replay, this.ball, practice?Math.max(0,this.replayT-from):real*pace, { netTouch: true, hand: 0, real });
    this.hud.clear();
    if (practice) { const r=s.result!, own=this.role==='keeper'?r.keeperTarget:r.target, opponent=this.role==='keeper'?r.target:r.keeperTarget, at=this.role==='keeper'?r.keeperCommitAt:r.shooterLockedAt; const fmt=(n:number|null)=>n===null?'–':Math.round(n*1000)+'ms'; useGame.getState().patchHud({reviewTimeline:this.reviewTimeline(),reviewInfo:{time:fmt(this.replayT),input:fmt(at),mine:own?own.x.toFixed(2):'–',opponent:opponent?opponent.x.toFixed(2):'–'}}); }
  }
}

const keysOf = (d: InputHub['device']) => d === 'keyboard' || d === 'gamepad';
let onHaptic: (ms: number) => void = () => undefined;
export const setHaptics = (f: (ms: number) => void): void => { onHaptic = f; };

