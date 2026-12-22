import { DT, FULL_CHARGE, IDEAL_RELEASE, LAST_RELEASE, MAX_CHARGE } from './constants';
import { KeeperAI } from './ai/keeperAI';
import { readKeeper } from './ai/perception';
import { ShooterAI, SHOOTER_LOCK } from './ai/shooterAI';
import type { DifficultyConfig } from './difficulty';
import { BALL_SPOT, kickSigma, strike, type KickTuning } from './kick';
import { solveLaunch } from './ball';
import { KeeperMotion } from './motion/keeperMotion';
import { ShooterMotion } from './motion/shooterMotion';
import { Rng } from './rng';
import type { KeeperProfile, ShooterProfile } from './roster';
import type { Habits } from './stats';
import type { Foot, KickCommand, KickResult, Pose, Role, Technique, Vec2, Vec3 } from './types';
import type { Hit, PkWorld } from './world';

export interface KickOptions {
  world: PkWorld; cfg: DifficultyConfig; seed: number; habits: Habits; pressure: number;
  shooter: ShooterProfile; keeper: KeeperProfile;
  /** null = both sides are CPU (title screen) */
  human: Role | null;
  playerFoot: Foot;
}
export interface Input {
  /** shooter */
  start: boolean; holding: boolean; released: boolean; aim: Vec2; curl: number;
  /** keeper */
  dive: Vec2 | null;
}
export const idleInput = (): Input => ({ start: false, holding: false, released: false, aim: { x: 0, y: 0.9 }, curl: 0, dive: null });

export type SimEvent = { type: 'start' | 'step' | 'kick' | 'dive' | 'land' | 'result'; strength: number } | { type: 'hit'; hit: Hit; strength: number };
export type ReasonCode =
  | 'wrongFooted' | 'beatHim' | 'calmFinish' | 'releasedEarly' | 'releasedLate' | 'noRelease' | 'overpowered' | 'tooWeak' | 'aimMoved' | 'keeperRead' | 'tooCentral' | 'frame'
  | 'goodRead' | 'greatReflex' | 'divedEarly' | 'fooled' | 'wrongWay' | 'tooLate' | 'justShort' | 'stayed' | 'theyMissed';

/** A release before this moment only cancels the charge. */
const ARMED_FROM = -0.5;
const PLAYER_LOAD = 0.13;
const PLAYER_SKILL = { accuracy: 0.8, shotPower: 0.4 };
/** hip yaw (rad) that a person can tell from neutral */
const VISIBLE_YAW = 0.07;

/** One penalty from the whistle to the outcome, advanced in fixed 1/120 s steps. */
export class KickSim {
  readonly shooter: ShooterMotion;
  readonly keeper: KeeperMotion;
  readonly events: SimEvent[] = [];
  phase: 'ready' | 'runup' | 'flight' | 'result' = 'ready';
  t: number;
  charge = 0;
  aim: Vec2 = { x: 0, y: 0.9 };
  result: KickResult | null = null;
  reasons: ReasonCode[] = [];
  locked = false;

  private readonly rng: Rng;
  private readonly shooterAI: ShooterAI | null;
  private readonly keeperAI: KeeperAI | null;
  private readonly wait: number;
  private waited = 0;
  private releaseT: number | null = null;
  private held = false; private hold = 0;
  private aimLog: { t: number; x: number; y: number }[] = [];
  private command: KickCommand | null = null;
  private speed = 0; private intended: Vec2 = { x: 0, y: 0 };
  private tellT: number | null = null; private loadSeenT: number | null = null; private aimAtLoad: Vec2 | null = null; private switchT: number | null = null;
  private keeperCommitT: number | null = null; private keeperTarget: Vec2 | null = null;
  private stepIndex = 0; private landed = false;

  constructor(readonly o: KickOptions) {
    this.rng = new Rng(o.seed);
    const { cfg, human } = o;
    this.shooterAI = human === 'shooter' ? null : new ShooterAI(o.shooter, cfg, o.habits, this.rng.fork());
    this.keeperAI = human === 'keeper' ? null : new KeeperAI(o.keeper, cfg, o.habits, this.rng.fork());
    this.shooter = new ShooterMotion(this.shooterAI?.plan ?? { foot: o.playerFoot, duration: 2.1, angle: 0.5, stutters: [], bounce: 0.45, tell: 1, tellLead: 0.44, deception: { fakeX: 0, gaze: 0, shoulders: 0 } });
    this.keeper = new KeeperMotion({ reach: o.keeper.reach, spring: o.keeper.spring }, this.rng.range(0, 6));
    this.t = this.shooter.start;
    this.wait = human === 'shooter' ? 12 : this.rng.range(1.1, 2.4);
    this.keeper.step(DT, this.t, null);
    o.world.reset(); o.world.setKeeper(this.keeper.pose, true);
  }

  get shooterPose(): Pose { return this.shooter.pose; }
  get keeperPose(): Pose { return this.keeper.pose; }
  /** Expected 1-sigma error if the player released now: drives the reticle size. */
  get expectedError(): number {
    return kickSigma({ aim: this.aim, power: this.charge, timingError: 0, aimDrift: this.drift(), technique: 'inside', curl: 0 }, this.tuning());
  }

  step(input: Input): void {
    this.events.length = 0;
    const { human } = this.o;
    if (this.phase === 'ready') {
      this.waited += DT;
      if (this.waited > this.wait || (human === 'shooter' && input.start)) { this.phase = 'runup'; this.emit('start', 1); }
    } else this.t += DT;
    if (this.shooterAI) this.shooterAI.act(this.t, this.keeper.cues); else this.playerShoots(input);
    this.moveShooter();
    if (this.keeperAI) this.cpuKeeps(); else if (input.dive) this.dive(input.dive, PLAYER_LOAD, 1);
    this.moveKeeper();
    if (this.phase === 'runup' && this.t >= -1e-6) this.strikeBall();
    this.o.world.step();
    for (const hit of this.o.world.hits) this.events.push({ type: 'hit', hit, strength: hit.speed });
    this.observe();
    if (this.phase === 'flight' && this.o.world.outcome) this.finish();
  }

  private emit(type: 'start' | 'step' | 'kick' | 'dive' | 'land' | 'result', strength: number): void { this.events.push({ type, strength }); }

  private tuning(): KickTuning { return { window: this.o.cfg.window, errorScale: this.o.cfg.errorScale, ...PLAYER_SKILL }; }

  private playerShoots(input: Input): void {
    if (this.locked || this.phase === 'flight' || this.phase === 'result') return;
    this.aim = { x: input.aim.x, y: input.aim.y };
    if (this.phase !== 'runup') return;
    this.aimLog.push({ t: this.t, ...this.aim });
    if (this.aimLog.length > 40) this.aimLog.shift();
    if (input.holding) { this.held = true; this.hold += DT; this.charge = Math.min(MAX_CHARGE, this.hold / FULL_CHARGE); }
    if (input.released && this.held) {
      if (this.t < ARMED_FROM) { this.held = false; this.hold = 0; this.charge = 0; } else this.lock(this.t, input.curl);
    } else if (this.t >= LAST_RELEASE) this.lock(null, 0);
  }

  private lock(at: number | null, curl: number): void {
    this.locked = true; this.releaseT = at;
    const power = at === null ? Math.max(0.12, this.charge * 0.6) : this.charge;
    const technique: Technique = at !== null && power < 0.24 && Math.abs(this.aim.x) < 0.9 && this.aim.y > 0.8 ? 'panenka' : power > 0.86 ? 'instep' : 'inside';
    this.command = { aim: this.aim, power, timingError: at === null ? 0.16 : at - IDEAL_RELEASE, aimDrift: this.drift(), technique, curl };
  }

  /** Average aim speed over the last 150 ms, m/s. */
  private drift(): number {
    const log = this.aimLog, last = log[log.length - 1];
    if (!last) return 0;
    let i = log.length - 1, d = 0;
    while (i > 0 && log[i - 1]!.t > last.t - 0.15) { d += Math.hypot(log[i]!.x - log[i - 1]!.x, log[i]!.y - log[i - 1]!.y); i--; }
    return d / 0.15;
  }

  private moveShooter(): void {
    const ai = this.shooterAI;
    const input = ai ? { aim: ai.aim, power: ai.power, technique: ai.technique }
      : { aim: this.aim, power: this.command?.power ?? Math.max(0.5, this.charge), technique: this.command?.technique ?? 'inside' as const };
    this.shooter.step(DT, input, this.phase === 'ready');
    const f = this.shooter.footfalls;
    if (this.phase !== 'ready' && this.stepIndex < f.length && this.t >= f[this.stepIndex]!) { this.stepIndex++; this.emit('step', this.stepIndex / f.length); }
  }

  private cpuKeeps(): void {
    if (this.phase === 'ready') return;
    const a = this.keeperAI!.act(this.t, this.shooter.cues);
    if (!a) return;
    if (a.type === 'feint') this.keeper.feint(a.kind, a.dir, a.strength);
    else if (a.type === 'dive') this.dive(a.target, this.o.cfg.keeperLoad, this.o.cfg.tell);
    else this.keeper.shuffleTo(a.x);
  }

  private dive(target: Vec2, load: number, tell: number): void {
    if (this.keeper.dive || this.phase === 'ready' || this.phase === 'result') return;
    this.keeperCommitT = this.t; this.keeperTarget = { ...target };
    this.keeper.commit(target, { load, tell, ...(this.keeperAI ? { maxLoad: 0.5 } : {}), arrive: 10.9 / (this.keeperAI ? 23.5 : (this.o.cfg.speed[0] + this.o.cfg.speed[1]) / 2) }, this.keeperAI ? this.o.cfg.cpuHands : this.o.cfg.handAssist);
    this.emit('dive', 1);
  }

  private moveKeeper(): void {
    const { world } = this.o;
    this.keeper.holding = world.held;
    this.keeper.step(DT, this.t, this.phase === 'flight' ? world.ball : null);
    world.setKeeper(this.keeper.pose);
    const d = this.keeper.dive;
    if (d && !d.grounded && !this.landed && this.t >= d.land) { this.landed = true; this.emit('land', 1); }
  }

  private strikeBall(): void {
    let vel: Vec3, spin: Vec3;
    if (this.shooterAI) {
      const c = this.shooterAI.command(this.o.pressure);
      this.command = c.command; this.speed = c.speed; this.intended = c.command.aim;
      spin = { x: c.command.technique === 'panenka' ? 18 : 8, y: c.command.technique === 'inside' ? -Math.sign(c.target.x) * 14 : this.rng.range(-6, 6), z: 0 };
      vel = solveLaunch(BALL_SPOT, c.target, c.speed, spin);
    } else {
      if (!this.command) this.lock(null, 0);
      const s = strike(this.command!, this.tuning(), this.rng);
      this.speed = s.speed; this.intended = this.command!.aim; vel = s.vel; spin = s.spin;
    }
    this.o.world.kick(vel, spin);
    this.phase = 'flight';
    this.emit('kick', this.speed / 28);
  }

  /** Bookkeeping of what was visible when, for reaction times and feedback. */
  private observe(): void {
    if (this.phase === 'ready') return;
    const { shooter, keeper, t } = this;
    if (this.tellT === null && this.shooterAI && t >= -0.8 && (Math.abs(shooter.cues.hipYaw) > VISIBLE_YAW || t >= -0.2)) this.tellT = t;
    if (this.shooterAI) return;
    if (this.loadSeenT === null && readKeeper(keeper.cues) !== 0) { this.loadSeenT = t; this.aimAtLoad = { ...this.aim }; }
    if (this.aimAtLoad && this.switchT === null && !this.locked && Math.abs(this.aim.x - this.aimAtLoad.x) > 0.8) this.switchT = t;
  }

  private finish(): void {
    const { world, human } = this.o, outcome = world.outcome!;
    this.phase = 'result';
    const lockT = this.shooterAI ? this.shooterAI.log?.lockedAt ?? SHOOTER_LOCK : this.releaseT ?? LAST_RELEASE;
    const reaction = human === 'keeper'
      ? this.keeperCommitT !== null && this.tellT !== null ? (this.keeperCommitT - this.tellT) * 1000 : null
      : human === 'shooter' && this.switchT !== null && this.loadSeenT !== null ? (this.switchT - this.loadSeenT) * 1000 : null;
    this.result = {
      outcome, target: { ...this.intended }, crossing: world.crossing ? { ...world.crossing } : null, speed: this.speed,
      keeperTarget: this.keeperTarget, keeperCommitAt: this.keeperCommitT, shooterLockedAt: lockT,
      reactionMs: reaction !== null && reaction > 120 && reaction < 1200 ? Math.round(reaction) : null,
      timingErrorMs: human === 'shooter' && this.command ? Math.round(this.command.timingError * 1000) : null,
      decisions: [this.shooterAI?.log, this.keeperAI?.log].flatMap((l) => (l ? [l] : [])),
    };
    this.reasons = human ? (human === 'shooter' ? this.explainShot(outcome === 'goal') : this.explainSave(outcome)) : [];
    this.shooter.setMood(outcome === 'goal' ? 'celebrate' : 'dejected');
    this.keeper.setMood(outcome === 'goal' ? 'dejected' : 'celebrate');
    this.emit('result', 1);
  }

  private explainShot(goal: boolean): ReasonCode[] {
    const c = this.command!, r = this.result!, w = this.o.cfg.window, end = r.crossing?.x ?? r.target.x, dive = this.keeper.dive;
    if (goal) return [dive && dive.dir !== 0 && dive.dir !== Math.sign(end) ? 'wrongFooted' : dive && Math.abs(c.timingError) <= w ? 'beatHim' : 'calmFinish'];
    const out: ReasonCode[] = [];
    if (this.releaseT === null) out.push('noRelease');
    else if (c.timingError < -w * 1.3) out.push('releasedEarly');
    else if (c.timingError > w * 1.3) out.push('releasedLate');
    if (c.power > 0.98) out.push('overpowered');
    if (c.aimDrift > 6) out.push('aimMoved');
    if (r.outcome === 'saved') out.push(Math.abs(end) < 1.5 ? 'tooCentral' : this.speed < 18.5 && !out.length ? 'tooWeak' : 'keeperRead');
    else if (!out.length) out.push('frame');
    return out;
  }

  private explainSave(outcome: string): ReasonCode[] {
    const r = this.result!, end = r.crossing?.x ?? r.target.x, d = this.keeper.dive, side = Math.abs(end) < 0.9 ? 0 : Math.sign(end);
    const fake = this.shooter.plan.deception, tell = this.tellT ?? -0.2;
    if (outcome === 'miss' || outcome === 'post') return ['theyMissed'];
    if (outcome === 'saved') return [(r.keeperCommitAt ?? 0) > tell + 0.1 ? 'goodRead' : 'greatReflex'];
    if (!d) return ['stayed'];
    if (d.dir !== side && d.start < r.shooterLockedAt) return ['divedEarly'];
    if (d.dir !== side) return [fake.gaze > 0 && Math.sign(fake.fakeX) === d.dir ? 'fooled' : d.dir === 0 ? 'stayed' : 'wrongWay'];
    return [d.reach > this.arrival() + 0.05 ? 'tooLate' : 'justShort'];
  }
  /** seconds after contact at which the ball reached the keeper's plane (approximation from its speed) */
  private arrival(): number { return 11.3 / Math.max(8, this.speed * 0.93); }
}
