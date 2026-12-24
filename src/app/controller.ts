import type { GameAudio } from '../audio/audio';
import { DT, LAST_RELEASE } from '../core/constants';
import { RUN_UP_ORDER, TECHNIQUE_ORDER } from '../core/kick';
import { DIFFICULTIES, type DifficultyConfig } from '../core/difficulty';
import { createShootout, isSuddenDeath, KICKS_EACH, kicksOf, nextTeam, recordKick, stakes, winnerOf, type Shootout } from '../core/match';
import { lerp, smooth } from '../core/mathx';
import { copyPose, createPose, lerpPose } from '../core/pose';
import { clubOf, KEEPERS, keeperOf, SHOOTERS, shooterOf, type KeeperProfile, type ShooterProfile } from '../core/roster';
import { KickSim } from '../core/session';
import { counted, habits } from '../core/stats';
import type { BallState, Difficulty, KickRecord, Role, RunUp, Technique, Vec3 } from '../core/types';
import type { PkWorld } from '../core/world';
import type { Key } from '../i18n';
import type { InputHub } from '../input/hub';
import { AMBIENCE_ORDER } from '../render/ambience';
import type { CharacterSpec } from '../render/character';
import { heroShot, keeperShot, menuShot, replayShot, shooterShot, type ReplayAngle, type Shot } from '../render/cameras';
import type { GameView, Marker } from '../render/gameView';
import type { Storage } from '../storage/db';
import type { HudCanvas } from './hudCanvas';
import { copyBall, lerpVec, ReplayBuffer } from './replay';
import { TUTORIAL, type Scenario } from './scenarios';
import { useGame, type Hud } from './store';

export interface MatchConfig { mode: 'shootout' | 'shooter' | 'keeper'; difficulty: Difficulty; opponent: string | null }
type Stage = 'menu' | 'intro' | 'live' | 'after' | 'replay';
type Flow = { kind: 'match'; cfg: MatchConfig; shootout: Shootout | null; kicks: KickRecord[]; order: readonly number[] } | { kind: 'tutorial'; step: number } | { kind: 'practice'; s: Scenario } | null;

const SERIES = 10, INTRO = 0.85, CARD = 2.3, AFTER = 2.5, REPLAY_SPEED = 0.36, MAX_STEPS = 16;
/** The last moments before the strike are shown slowly, so there is time to watch the keeper and answer. */
const FOCUS_FROM = -0.72, FOCUS_FULL = -0.55, STRONG_FOCUS = 0.28;
const you = { look: { skin: '#dba77f', hair: '#1c1512', style: 'crop', beard: 0, build: 0.5 } as const, club: 'kaze' };
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** Runs the game: fixed-step simulation, cameras, sound, replays and match flow. No React in here. */
export class GameController {
  sim: KickSim | null = null;
  private stage: Stage = 'menu'; private stageT = 0; private flow: Flow = null; private scenario: Scenario | null = null;
  private acc = 0; private last = 0; private raf = 0; private scale = 1; private pace = 1; private focused = false; private time = 0; private seed = (Date.now() ^ 0x5bd1e995) >>> 0;
  private readonly prevS = createPose(); private readonly prevK = createPose(); private readonly outS = createPose(); private readonly outK = createPose();
  private readonly ball: BallState = { pos: vec(), vel: vec(), spin: vec(), quat: [0, 0, 0, 1] }; private readonly prevBall = vec();
  private readonly buffer = new ReplayBuffer(); private odd = false; private replayT = 0; private angle: ReplayAngle = 'strike';
  private readonly S = vec(); private readonly K = vec();
  private metId = ''; private introFor = INTRO;
  private specKey = ''; private frozenAt: number | null = null; private heart = 0;

  constructor(readonly view: GameView, private readonly audio: GameAudio, private readonly storage: Storage, readonly hub: InputHub, private readonly hud: HudCanvas, private readonly world: PkWorld) {
    hub.onSkip = () => this.skip(); hub.onPause = () => { const s = useGame.getState(); if (s.screen === 'play') { if (s.paused) this.resume(); else this.pause(); } };
    hub.onKick = (i, step) => { const h = useGame.getState().hud, n = TECHNIQUE_ORDER.length; this.choose(TECHNIQUE_ORDER[i ?? (TECHNIQUE_ORDER.indexOf(h.technique) + step + n) % n]!, h.runUp); };
    hub.onRunUp = (step) => { const h = useGame.getState().hud, n = RUN_UP_ORDER.length; this.choose(h.technique, RUN_UP_ORDER[(RUN_UP_ORDER.indexOf(h.runUp) + step + n) % n]!); };
    this.demo();
  }

  // ---- public actions -------------------------------------------------
  startMatch(cfg: MatchConfig): void {
    this.audio.play('confirm');
    this.flow = { kind: 'match', cfg, shootout: cfg.mode === 'shootout' ? createShootout(this.rand() < 0.5 ? 'you' : 'cpu') : null, kicks: [], order: this.shuffle(8) };
    this.metId = ''; this.weather();
    useGame.getState().set({ screen: 'play', paused: false, result: null });
    this.nextKick();
  }
  /** Your run-up, and the kind of kick for keys and gamepads (a flick chooses its own). Ignored once the run-up has begun. */
  choose(technique: Technique, runUp: RunUp): void {
    if (!useGame.getState().hud.choosing || !this.sim?.choose(runUp)) return;
    this.hub.kind = technique; this.audio.play('tick', 0.5); useGame.getState().patchHud({ technique, runUp });
    if (!this.scenario) this.saveSettings({ technique, runUp });
  }
  private shuffle(n: number): number[] {
    const o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!]; }
    return o;
  }
  private weather(): void { const want = useGame.getState().settings.ambience; this.view.setAmbience(want === 'auto' ? AMBIENCE_ORDER[Math.floor(this.rand() * AMBIENCE_ORDER.length)]! : want); }
  startTutorial(step = 0): void { this.flow = { kind: 'tutorial', step }; useGame.getState().set({ screen: 'play', paused: false }); this.nextKick(); }
  tutorialNext(): void {
    if (this.flow?.kind !== 'tutorial') return;
    if (this.flow.step >= TUTORIAL.length - 1) { this.saveSettings({ tutorialDone: true }); this.quit(); return; }
    this.startTutorial(this.flow.step + 1);
  }
  startPractice(s: Scenario): void { this.flow = { kind: 'practice', s }; useGame.getState().set({ screen: 'play', paused: false }); this.nextKick(); }
  restart(): void { const f = this.flow; if (f?.kind === 'match') this.startMatch({ ...f.cfg }); else { useGame.getState().set({ paused: false, screen: 'play' }); this.nextKick(); } }
  pause(): void { if (this.stage === 'menu') return; useGame.getState().set({ paused: true }); this.audio.setTension(0.1); }
  resume(): void { useGame.getState().set({ paused: false }); this.last = performance.now(); this.acc = 0; }
  quit(): void { if (this.flow?.kind === 'tutorial') this.saveSettings({ tutorialDone: true }); this.flow = null; this.audio.setSlow(false); useGame.getState().set({ screen: 'title', paused: false }); this.demo(); }
  skip(): void {
    if (useGame.getState().paused) return;
    if (this.stage === 'intro' && this.stageT > 0.35) { this.stageT = 99; return; }
    if (this.stage === 'replay') this.advance(); else if (this.stage === 'after' && this.stageT > 0.55) this.afterResult(true);
  }
  saveSettings(p: Partial<ReturnType<typeof useGame.getState>['settings']>): void {
    const g = useGame.getState(), s = { ...g.settings, ...p }; g.set({ settings: s }); void this.storage.saveSettings(s);
    this.audio.volumes(s); this.hub.sensitivity = s.sensitivity;
  }
  async clearRecords(): Promise<void> { await this.storage.clearKicks(); useGame.getState().set({ records: [] }); }
  setSeed(n: number): void { this.seed = n >>> 0; }
  /** Test hook: hold the simulation at time t. */
  freeze(t: number | null): void { this.frozenAt = t; }

  run(): void { this.last = performance.now(); const tick = (now: number) => { this.raf = requestAnimationFrame(tick); this.frame(now); }; this.raf = requestAnimationFrame(tick); }
  stop(): void { cancelAnimationFrame(this.raf); }

  // ---- kicks ------------------------------------------------------------
  private rand(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  private demo(): void {
    this.scenario = null; this.stage = 'menu'; this.weather();
    this.build(null, SHOOTERS[Math.floor(this.rand() * SHOOTERS.length)]!, KEEPERS[Math.floor(this.rand() * KEEPERS.length)]!, DIFFICULTIES.world, 'world', 0);
    this.hub.enabled = false; this.audio.setTension(0.12); this.view.excite(0.08); this.scale = 1;
  }

  private nextKick(): void {
    const f = this.flow, g = useGame.getState(); if (!f) return;
    const s = f.kind === 'match' ? this.matchKick(f) : this.stagedKick(f.kind === 'tutorial' ? TUTORIAL[f.step]! : f.s, f.kind === 'tutorial' ? f.step : null);
    this.hub.reset(s.human ?? 'none'); this.hub.enabled = false; this.hub.sensitivity = g.settings.sensitivity; this.hub.foot = g.settings.foot; this.hub.kind = g.settings.technique;
    this.pace = 1; this.focused = false;
    this.stage = 'intro'; this.stageT = 0; this.audio.setSlow(false);
    const met = f.kind === 'match' && s.hud.opponent !== this.metId; this.metId = s.hud.opponent ?? ''; this.introFor = met ? CARD : INTRO;
    this.audio.setTension(s.pressure > 0.5 ? 0.75 : 0.42); this.view.excite(0.12 + s.pressure * 0.12);
    g.patchHud({ outcome: null, reason: null, speed: null, reaction: null, timing: null, replay: false, intro: true, hint: null, choosing: false, canFeint: false, card: met, technique: s.human === 'shooter' ? g.settings.technique : this.sim!.technique, runUp: this.sim!.runUp, ...s.hud });
  }

  private matchKick(f: Extract<Flow, { kind: 'match' }>): { human: Role; pressure: number; hud: Partial<Hud> } {
    const { cfg } = f, so = f.shootout, human: Role = so ? (nextTeam(so) === 'you' ? 'shooter' : 'keeper') : cfg.mode === 'keeper' ? 'keeper' : 'shooter';
    const n0 = so ? 0 : f.kicks.length, at = (i: number) => f.order[i % f.order.length]!;
    // Without a fixed opponent every kick of a series brings somebody new; in a shootout their keeper stays and the takers rotate.
    const keeper = cfg.opponent && cfg.mode !== 'keeper' ? keeperOf(cfg.opponent) : KEEPERS[at(n0)]!, shooter = so ? SHOOTERS[at(Math.floor(so.kicks.length / 2))]! : cfg.opponent && cfg.mode === 'keeper' ? shooterOf(cfg.opponent) : SHOOTERS[at(n0)]!;
    const stake = so ? stakes(so) : null, pressure = stake === 'must' ? 1 : stake === 'win' ? 0.7 : so && isSuddenDeath(so) ? 0.8 : 0;
    this.scenario = null; this.scale = 1;
    this.build(human, shooter, keeper, DIFFICULTIES[cfg.difficulty], cfg.difficulty, pressure);
    const youK = so ? kicksOf(so, 'you') : f.kicks.map((k) => k.success), n = so ? Math.floor(so.kicks.length / 2) + 1 : f.kicks.length + 1;
    const label: Key | null = !stake ? (so && isSuddenDeath(so) ? 'sudden' : null) : human === 'shooter' ? (stake === 'win' ? 'win' : 'must') : stake === 'must' ? 'saveWin' : 'saveMust';
    return { human, pressure, hud: { mode: cfg.mode, role: human, difficulty: cfg.difficulty, opponent: (human === 'shooter' ? keeper : shooter).id, you: youK, cpu: so ? kicksOf(so, 'cpu') : [], kick: n, total: so ? Math.max(KICKS_EACH, n) : SERIES, stake: label, tutorial: null, notice: null } };
  }

  private stagedKick(s: Scenario, step: number | null): { human: Role | null; pressure: number; hud: Partial<Hud> } {
    this.scenario = s; this.scale = s.scale;
    const shooter = shooterOf(s.shooter), keeper = keeperOf(s.keeper);
    this.build(s.human, shooter, keeper, { ...DIFFICULTIES[s.difficulty], ...s.patch }, s.difficulty, 0);
    return { human: s.human, pressure: 0, hud: { mode: step === null ? 'practice' : 'tutorial', role: s.view, difficulty: s.difficulty, opponent: (s.view === 'shooter' ? keeper : shooter).id, you: [], cpu: [], kick: 1, total: 0, stake: null, notice: null, tutorial: step === null ? null : { step, done: false, watch: s.human === null } } };
  }

  private build(human: Role | null, shooter: ShooterProfile, keeper: KeeperProfile, cfg: DifficultyConfig, difficulty: Difficulty, pressure: number): void {
    const { settings, lang } = useGame.getState();
    const past = counted(this.storage.all()).filter((k) => k.difficulty === difficulty);
    this.world.reset(); this.view.resetBall(); this.buffer.clear(); this.acc = 0;
    this.sim = new KickSim({ world: this.world, cfg, seed: Math.floor(this.rand() * 4294967296), habits: habits(this.scenario ? [] : past), pressure, shooter, keeper, human, playerFoot: settings.foot,
      ...(this.scenario ? { technique: this.scenario.technique ?? null, runUp: this.scenario.runUp ?? 'normal' } : human === 'shooter' ? { runUp: settings.runUp } : {}) });
    const spec = (p: ShooterProfile | KeeperProfile, isKeeper: boolean): CharacterSpec => { const c = clubOf(p.club); return { look: p.look, kit: isKeeper ? c.keeper : c.outfield, number: p.number, name: p.name.en.split(' ').pop()!.toUpperCase(), sponsor: isKeeper ? 'VOLTIDE' : 'ORBEX', keeper: isKeeper }; };
    const mine = (isKeeper: boolean): CharacterSpec => { const c = clubOf(you.club); return { look: you.look, kit: isKeeper ? c.keeper : c.outfield, number: isKeeper ? 1 : 10, name: 'YOU', sponsor: isKeeper ? 'VOLTIDE' : 'ORBEX', keeper: isKeeper }; };
    // Your team plays in Kazenagi colours, so opponents from that club wear the away look of another one.
    const away = <P extends ShooterProfile | KeeperProfile>(p: P): P => (human && p.club === you.club ? { ...p, club: 'norte' } : p);
    const key = `${human}|${shooter.id}|${keeper.id}|${lang}`;
    if (key !== this.specKey) { this.specKey = key; this.view.setPlayers(human === 'shooter' ? mine(false) : spec(away(shooter), false), human === 'keeper' ? mine(true) : spec(away(keeper), true)); }
    this.snap(); this.snap();
  }

  /** Remembers the state before a step for render interpolation. */
  private snap(): void { const s = this.sim!; copyPose(s.shooterPose, this.prevS); copyPose(s.keeperPose, this.prevK); Object.assign(this.prevBall, this.world.ball.pos); }

  // ---- frame --------------------------------------------------------------
  frame(now: number): void {
    const real = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now;
    const { paused, screen } = useGame.getState(); if (!this.sim || screen === 'error') return;
    if (paused) { this.hub.poll(now); this.render(0, 0); return; }
    this.time += real; this.stageT += real; this.hub.poll(now); this.focus(real);
    if (this.stage === 'intro' && this.stageT >= this.introFor) this.goLive();
    if (this.stage === 'replay') { this.playReplay(real); return; }
    if (this.stage !== 'intro') this.simulate(now, real);
    if (this.stage === 'after' && this.stageT >= AFTER) this.afterResult(false);
    this.render(real * this.pace, real);
  }

  private goLive(): void {
    this.stage = 'live'; this.stageT = 0; this.hub.enabled = this.sim!.o.human !== null; this.audio.play('whistle', 0.55);
    const human = this.sim!.o.human;
    useGame.getState().patchHud({ intro: false, card: false, hint: this.hint(), choosing: human === 'shooter' && (!this.scenario || !!this.scenario.choose), canFeint: human === 'keeper' && (!this.scenario || this.scenario.difficulty !== 'beginner') });
  }
  /** Slows time while the shooter waits for the keeper to move, and lets it run again with the flick. */
  private focus(real: number): void {
    const s = this.sim!, { aid } = useGame.getState().settings, slow = aid === 'off' ? 1 : aid === 'on' ? STRONG_FOCUS : s.o.cfg.focus;
    const on = this.stage === 'live' && s.o.human === 'shooter' && s.phase === 'runup' && !s.locked, want = on ? Math.min(this.scale, lerp(this.scale, slow, smooth(FOCUS_FROM, FOCUS_FULL, s.t))) : this.scale;
    this.pace = on || this.stage !== 'live' ? want : this.pace + (want - this.pace) * Math.min(1, real * 12);
    const deep = on && slow < 1 && s.t > FOCUS_FROM; if (deep !== this.focused) { this.focused = deep; this.audio.setSlow(deep); }
  }
  private hint(): Key | null {
    const s = this.sim!, d = ({ touch: 'Touch', mouse: 'Mouse', keyboard: 'Keyboard', gamepad: 'Gamepad' } as const)[this.hub.device];
    if (s.o.human === 'keeper') return s.keeper.dive ? null : `hKeep${d}`;
    if (s.o.human === 'shooter') return s.phase === 'ready' ? `hShootStart${d}` : s.locked ? (s.reasons.length ? null : `k_${s.technique}`) : s.armed ? `hShoot${d}` : 'hWatch';
    return null;
  }

  private simulate(now: number, real: number): void {
    const s = this.sim!;
    this.acc += real * this.pace; s.rate = this.pace;
    let n = 0;
    while (this.acc >= DT && n < MAX_STEPS) {
      if (this.frozenAt !== null && s.t >= this.frozenAt && s.phase !== 'ready') { this.acc = 0; break; }
      this.acc -= DT; n++; this.snap();
      s.step(this.hub.sample(now - (this.acc / this.pace) * 1000));
      this.odd = !this.odd; if (this.odd || s.events.length) this.buffer.record(s);
      this.react();
    }
    if (n === MAX_STEPS) this.acc = 0; // fell far behind: slow down instead of spiralling
    if (this.stage === 'live') {
      const g = useGame.getState(), h = this.hint(); if (h !== g.hud.hint) g.patchHud({ hint: h });
      const keys = this.hub.device === 'keyboard' || this.hub.device === 'gamepad'; if (keys !== g.hud.keys) g.patchHud({ keys });
      if (g.hud.choosing && s.phase !== 'ready') g.patchHud({ choosing: false });
      if (g.hud.canFeint && (s.keeper.dive || s.t > -0.3)) g.patchHud({ canFeint: false });
    }
    this.heartbeat(real);
  }
  private heartbeat(real: number): void {
    if (this.stage !== 'live' || this.sim!.o.pressure < 0.5) return;
    if ((this.heart -= real) <= 0) { this.audio.play('heart', 0.7); this.heart = 0.78; }
  }

  private react(): void {
    const s = this.sim!, a = this.audio, menu = this.stage === 'menu', v = menu ? 0.25 : 1, { settings } = useGame.getState();
    for (const e of s.events) {
      if (e.type === 'step') a.play('step', 0.35 * v, 0.9 + this.rand() * 0.25);
      if (e.type === 'kick') { a.play('kick', (0.55 + e.strength * 0.5) * v, 1.1 - e.strength * 0.15); if (settings.shake && !menu) this.view.shake(0.012 * e.strength); this.buzz(18); }
      if (e.type === 'land') a.play('land', 0.6 * v);
      if (e.type === 'hit') {
        const g = Math.min(1, e.strength / 18) * v, { kind } = e.hit;
        if (kind === 'ground') { if (e.strength > 1) a.play('ground', g * 0.8); } else a.play(kind, kind === 'net' ? g * 0.8 : Math.max(0.35 * v, g));
        if ((kind === 'post' || kind === 'glove') && !menu) { if (settings.shake) this.view.shake(kind === 'post' ? 0.03 : 0.018); this.buzz(kind === 'post' ? 40 : 28); }
      }
      if (e.type === 'result') this.onResult();
    }
  }
  private buzz(ms: number): void { if (useGame.getState().settings.haptics && this.stage !== 'menu') onHaptic(ms); }

  private onResult(): void {
    const s = this.sim!, r = s.result!, goal = r.outcome === 'goal';
    if (this.stage === 'menu') { this.stageT = 0; return; }
    const human = s.o.human, success = human === 'keeper' ? r.outcome === 'saved' : goal;
    this.audio.play(goal ? 'cheer' : r.outcome === 'saved' ? (human === 'keeper' ? 'cheer' : 'groan') : 'ooh', goal || success ? 1 : 0.85);
    this.view.excite(success || goal ? 1 : 0.35); this.audio.setTension(success ? 0.9 : 0.35);
    this.stage = 'after'; this.stageT = 0; this.hub.enabled = false; this.heart = 0;
    const g = useGame.getState();
    g.patchHud({ outcome: r.outcome, success, reason: s.reasons[0] ?? null, speed: Math.round(r.speed * 3.6), reaction: r.reactionMs, timing: r.timingErrorMs, hint: null, choosing: false, canFeint: false, technique: s.technique, runUp: s.runUp });
    const f = this.flow;
    if (f?.kind === 'match' && human) {
      const rec: KickRecord = { ...r, at: Date.now(), mode: f.cfg.mode, role: human as Role, difficulty: f.cfg.difficulty, opponentId: human === 'shooter' ? s.o.keeper.id : s.o.shooter.id, success };
      f.kicks.push(rec); void this.storage.addKick(rec); g.set({ records: this.storage.all() });
      if (f.shootout) { f.shootout = recordKick(f.shootout, goal); g.patchHud({ you: kicksOf(f.shootout, 'you'), cpu: kicksOf(f.shootout, 'cpu') }); } else g.patchHud({ you: f.kicks.map((k) => k.success) });
    }
    if (f?.kind === 'tutorial') { const passed = TUTORIAL[f.step]!.passed; g.patchHud({ tutorial: { step: f.step, watch: human === null, done: passed ? passed(s) : true } }); }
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
    if (!skipped && this.wantsReplay()) { this.stage = 'replay'; this.stageT = 0; this.replayT = Math.max(this.buffer.start, -0.62); this.angle = 'strike'; this.audio.setSlow(true); this.view.resetBall(); useGame.getState().patchHud({ replay: true }); return; }
    this.advance();
  }

  private advance(): void {
    const f = this.flow, g = useGame.getState(); this.audio.setSlow(false);
    if (f?.kind === 'tutorial') { if (g.hud.tutorial?.done && !g.hud.tutorial.watch) { this.stage = 'after'; this.stageT = -1e6; return; } this.nextKick(); return; }
    if (f?.kind === 'match') {
      const winner = f.shootout ? winnerOf(f.shootout) : null;
      if (winner || (!f.shootout && f.kicks.length >= SERIES)) {
        g.set({ screen: 'result', result: { mode: f.cfg.mode, won: f.shootout ? winner === 'you' : null, kicks: f.kicks, you: f.shootout ? kicksOf(f.shootout, 'you') : f.kicks.map((k) => k.success), cpu: f.shootout ? kicksOf(f.shootout, 'cpu') : [] } });
        this.audio.play(winner === 'cpu' ? 'groan' : 'cheer'); this.demo(); return;
      }
    }
    this.nextKick();
  }

  // ---- drawing ----------------------------------------------------------------
  private locate(): void { const p = this.outS.root, k = this.outK.root; this.S.x = p[0]; this.S.y = p[1]; this.S.z = p[2]; this.K.x = k[0]; this.K.y = k[1]; this.K.z = k[2]; }

  private render(dt: number, real: number): void {
    const s = this.sim!, { view } = this, k = this.stage === 'intro' ? 1 : Math.min(1, this.acc / DT), w = this.world.ball;
    lerpPose(this.prevS, s.shooterPose, k, this.outS); lerpPose(this.prevK, s.keeperPose, k, this.outK);
    copyBall(w, this.ball); lerpVec(this.prevBall, w.pos, k, this.ball.pos); this.locate();
    view.pose(this.outS, this.outK, this.ball);
    const settings = useGame.getState().settings, hand = settings.shake ? 1 : 0;
    const shot = this.shot(s); this.marks(s);
    view.frame(shot, this.ball, dt, { netTouch: s.phase === 'flight' || s.phase === 'result', hand, real: real || 1 / 60 });
    if (this.stage === 'live') this.hud.draw(s, this.hub, view, (LAST_RELEASE - s.t) / (LAST_RELEASE - FOCUS_FROM)); else this.hud.clear();
    if (this.stage === 'menu' && s.phase === 'result' && this.stageT > 4.5) this.demo();
  }

  private shot(s: KickSim): Shot {
    const { view, S, K, ball } = this, a = view.aspect; let body = 1, shot: Shot;
    if (this.stage === 'menu') shot = menuShot(this.time, a);
    else if (this.stage === 'after' && this.stageT > 0.95 && this.flow?.kind === 'match') { shot = heroShot(s.result!.outcome === 'goal', S, K, this.stageT, a); }
    else if ((this.scenario?.view ?? s.o.human) === 'keeper') { const ks = keeperShot(s.t, s.keeper.dive?.launch ?? null, S, K, ball.pos, a); shot = ks; body = ks.body; }
    else shot = shooterShot(s.shooter.plan.foot, s.t, ball.pos, a);
    if (view.keeper) view.keeper.opacity = body;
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
    const { buffer, view } = this, from = this.replayT, s = this.sim!;
    this.replayT += real * REPLAY_SPEED * (from > 0.02 ? 1.25 : 1);
    const f = buffer.at(this.replayT), goal = s.result!.outcome === 'goal';
    if (!f || this.replayT > Math.min(buffer.end, 1.05)) { this.advance(); return; }
    const snd = buffer.soundBetween(from, this.replayT); if (snd === 'kick' || snd === 'post' || snd === 'glove') this.audio.play(snd, 0.9);
    lerpPose(f.a.shooter, f.b.shooter, f.k, this.outS); lerpPose(f.a.keeper, f.b.keeper, f.k, this.outK); copyBall(f.a.ball, this.ball); lerpVec(f.a.ball.pos, f.b.ball.pos, f.k, this.ball.pos); this.locate();
    this.angle = this.replayT < 0.05 ? 'strike' : goal ? 'net' : 'front';
    view.pose(this.outS, this.outK, this.ball); if (view.keeper) view.keeper.opacity = 1;
    if (this.angle === 'strike' && this.replayT > -0.2) view.mark('shooter', [{ bone: 'hips', mode: 'arrow', on: true }, { bone: s.shooter.plan.foot === 'right' ? 'footL' : 'footR', mode: 'ground', on: true }]); else view.clearMarks();
    view.frame(replayShot(this.angle, this.ball.pos, this.K, s.shooter.plan.foot, view.aspect), this.ball, real * REPLAY_SPEED, { netTouch: true, hand: 0, real });
    this.hud.clear();
  }
}

let onHaptic: (ms: number) => void = () => undefined;
export const setHaptics = (f: (ms: number) => void): void => { onHaptic = f; };
