import { predictCrossing } from './ball';
import { ARMED_FROM, BALL_R, DT, GOAL_H, GOAL_HALF_W, IDEAL_RELEASE, LAST_RELEASE } from './constants';
import { KeeperAI } from './ai/keeperAI';
import { LOAD, PLAIN_KEEPER, PLAIN_SHOOTER, type KeeperSkill, type ShooterSkill } from './cards/skills';
import { readKeeper } from './ai/perception';
import { ShooterAI, SHOOTER_LOCK } from './ai/shooterAI';
import type { DifficultyConfig } from './difficulty';
import { FORMS, flairOf, type FormId } from './motion/forms';
import { launch, RUN_UPS, strike, TECHNIQUES, type KickTuning, type Launch } from './kick';
import { clamp, smooth } from './mathx';
import { HANDS_Z, KeeperMotion, STANCES } from './motion/keeperMotion';
import { ShooterMotion, type ShooterPlan } from './motion/shooterMotion';
import { Rng } from './rng';
import { releaseReport, type ReleaseReport } from './releaseReport';
import type { KeeperProfile, ShooterProfile } from './roster';
import type { Habits } from './stats';
import type { Foot, KickCommand, KickResult, Pose, Role, RunUp, Shot, Technique, Vec2 } from './types';
import type { Hit, PkWorld } from './world';

export interface KickOptions {
  world: PkWorld; cfg: DifficultyConfig; seed: number; habits: Habits; pressure: number;
  shooter: ShooterProfile; keeper: KeeperProfile;
  /** who is played by a person; null = nobody (title screen), 'both' = a duel */
  human: Role | 'both' | null;
  /** the cards that people play with */
  skill?: { shooter?: ShooterSkill; keeper?: KeeperSkill };
  /** seconds that a person's push-off takes longer than in the older modes; whoever is quicker than others may use the rest to wait */
  heavy?: number;
  playerFoot: Foot;
  /** the kick a CPU shooter must use (practice) */
  technique?: Technique | null;
  /** instead of the run-up of the taker's form; only for staged practice and for replaying what the server decided */
  runUp?: RunUp;
  /** Force a CPU run-up only for a drill, independent of a human shooter’s choice. */
  cpuRunUp?: RunUp;
  /** nobody starts by themselves; the run-up begins with `begin()` */
  hold?: boolean;
}
export interface Input {
  /** shooter */
  start: boolean; shot: Shot | null;
  /** what an unfinished flick would be if the foot met the ball now */
  pending: (() => Shot | null) | null;
  /** pretend to look to this side of the goal */
  look: -1 | 0 | 1;
  /** keeper */
  dive: Vec2 | null; feint: -1 | 0 | 1;
}
export const idleInput = (): Input => ({ start: false, shot: null, pending: null, look: 0, dive: null, feint: 0 });

export type SimEvent = { type: 'start' | 'step' | 'kick' | 'dive' | 'land' | 'result'; strength: number } | { type: 'hit'; hit: Hit; strength: number };
export type ReasonCode =
  | 'wrongFooted' | 'beatHim' | 'calmFinish' | 'releasedEarly' | 'releasedLate' | 'noRelease' | 'overpowered' | 'tooWeak' | 'keeperRead' | 'tooCentral' | 'frame'
  | 'baited' | 'legSave' | 'fingertips' | 'goodRead' | 'greatReflex' | 'divedEarly' | 'fooled' | 'wrongWay' | 'tooLate' | 'justShort' | 'stayed' | 'theyMissed';

/** Until you flick, your body points nowhere: a late decision cannot be read. */
const NEUTRAL: Readonly<Vec2> = { x: 0, y: 0.9 };
/** Deciding earlier than this before contact gives a keeper time to read it. */
const EARLY = -0.4;
/** A late flick gives a keeper nothing to read, so against you their gloves follow the ball further. */
const VERSUS_YOU = 1.6;
/** Easier levels pull a flick that would just miss back towards the frame. */
const SAFE = { x: 3.15, y: 2.05 };
/** The loading of a real dive can always be seen for at least this long. */
const MIN_LOAD = 0.16;
/** A fake look has to come before the last strides, and works once per kick. */
const LOOK_UNTIL = -0.45;
/** What a decisive kick does to somebody without nerve. */
const SHAKY = 0.35, STEADY = 0.05;
/** hip yaw (rad) that a person can tell from neutral */
const VISIBLE_YAW = 0.07;
const plausible = (ms: number | null): number | null => (ms !== null && ms > 120 && ms < 1200 ? Math.round(ms) : null);
/** A kick nobody chose is skied: m/s, metres above the grass at the goal, metres to the side at most. Every ball that is struck gets as far as the goal, but doing nothing must never pay. */
const SKIED = { speed: 22, y: 3.7, x: 1.8 } as const;

/** One penalty from the whistle to the outcome, advanced in fixed 1/120 s steps. */
export class KickSim {
  readonly shooter: ShooterMotion;
  technique: Technique = 'inside';
  readonly runUp: RunUp;
  /** the taker's own way of kicking */
  readonly form: FormId;
  readonly keeper: KeeperMotion;
  readonly events: SimEvent[] = [];
  phase: 'ready' | 'runup' | 'flight' | 'result' = 'ready';
  t: number;
  aim: Vec2 = { ...NEUTRAL };
  /** how fast this kick is being shown (1 = real time), so that reactions are measured in the player's time */
  rate = 1;
  result: KickResult | null = null;
  reasons: ReasonCode[] = [];
  locked = false;

  private readonly rng: Rng;
  private readonly mine: ShooterSkill; private readonly gloves: KeeperSkill;
  private readonly shooterAI: ShooterAI | null;
  private readonly keeperAI: KeeperAI | null;
  private readonly wait: number;
  private waited = 0;
  private releaseT: number | null = null;
  private clock = 0;
  private command: KickCommand | null = null;
  private speed = 0; private intended: Vec2 = { x: 0, y: 0 };
  private tellT: number | null = null; private loadSeen: { at: number; side: number } | null = null; private flickedAt: number | null = null;
  private keeperCommitT: number | null = null; private keeperTarget: Vec2 | null = null;
  private keeperCommitBeforeContact: boolean | null = null;
  private keeperFeints={count:0,firstAt:null as number|null};
  /** Actual simulation phase of the accepted commitment, not rounded kick time. */
  get keeperBeforeContact(): boolean | null { return this.keeperCommitBeforeContact; }
  private stepIndex = 0; private landed = false;

  constructor(readonly o: KickOptions) {
    this.rng = new Rng(o.seed);
    const { cfg, human } = o;
    this.mine = o.skill?.shooter ?? PLAIN_SHOOTER; this.gloves = o.skill?.keeper ?? PLAIN_KEEPER;
    const shoots = human === 'shooter' || human === 'both', keeps = human === 'keeper' || human === 'both';
    this.shooterAI = shoots ? null : new ShooterAI(o.shooter, cfg, o.habits, this.rng.fork(), o.technique ?? null, o.cpuRunUp ?? o.runUp);
    const place = keeps ? 0 : o.keeper.offset * (this.rng.chance(0.5) ? 1 : -1);
    this.keeperAI = keeps ? null : new KeeperAI(o.keeper, cfg, o.habits, this.rng.fork(), human === 'shooter' ? o.playerFoot : o.shooter.foot, place, human === 'shooter', new Rng(o.seed ^ 0x5eed).next());
    this.form = this.shooterAI ? o.shooter.form : this.mine.form;
    if (this.shooterAI) this.technique = this.shooterAI.technique;
    this.runUp = this.shooterAI?.runUp ?? o.runUp ?? FORMS[this.form].runUp;
    this.shooter = this.makeShooter();
    const k = o.keeper;
    this.keeper = new KeeperMotion(keeps ? { stance: STANCES[this.gloves.stance], scale: this.gloves.height, spring: 1.1, quick: this.gloves.spring, readsBend: 1, fooled: shoots ? this.mine.swerve : 0 } : { reach: k.reach, spring: k.spring, scale: k.height, stance: STANCES[k.stance], offset: place }, this.rng.range(0, 6), keeps ? this.gloves.celebration : k.celebration);
    this.t = this.shooter.start;
    this.wait = shoots ? 12 : this.rng.range(1.1, 2.4);
    this.keeper.step(DT, this.t, null);
    o.world.reset(); o.world.setKeeper(this.keeper.pose, true);
  }

  private makeShooter(): ShooterMotion {
    const { shooterAI: ai, o, mine: me } = this, run = RUN_UPS[this.runUp], form = FORMS[this.form];
    const mine: ShooterPlan = { foot: o.playerFoot, duration: run.duration, angle: form.angle ?? TECHNIQUES.inside.angle, form: this.form, flair: me.flair ?? flairOf(o.shooter.id), stutters: run.stutters, holdBack: 0.34, hop: run.hop, bounce: me.bounce, scale: me.height, tell: 1, tellLead: 0.44 - run.hide, deception: { fakeX: 0, gaze: 0, shoulders: 0 } };
    return new ShooterMotion(ai?.plan ?? mine, this.technique, ai ? o.shooter.celebration : me.celebration);
  }

  /** Starts the run-up at once, without anybody standing around first. */
  begin(): void { if (this.phase === 'ready') { this.phase = 'runup'; this.emit('start', 1); } }

  get shooterPose(): Pose { return this.shooter.pose; }
  get keeperPose(): Pose { return this.keeper.pose; }
  /** A flick made now counts. */
  /** the taker chose this kick, it was not skied for want of a choice */
  get chosen(): boolean { return this.releaseT !== null; }
  get armed(): boolean { return this.phase === 'runup' && !this.locked && this.t >= ARMED_FROM; }

  step(input: Input): void {
    this.events.length = 0; this.clock += DT / this.rate;
    
    if (this.phase === 'ready') {
      this.waited += DT;
      if ((this.waited > this.wait && !this.o.hold) || (!this.shooterAI && input.start && !this.o.hold)) { this.phase = 'runup'; this.emit('start', 1); }
    } else this.t += DT;
    if (this.shooterAI) this.shooterAI.act(this.t, this.keeper.cues); else this.playerShoots(input);
    this.moveShooter();
    this.keeper.show = this.phase === 'ready' ? 1 : 1 - smooth(-1, -0.55, this.t);
    if (this.keeperAI) this.cpuKeeps(); else if (input.dive) this.dive(input.dive, this.gloves.load + (this.o.heavy ?? 0), 1); else if (input.feint && this.phase === 'runup') {
      if(this.keeper.feint('step',input.feint,this.gloves.tricks)&&this.o.human==='keeper'&&this.shooterAI){
        this.keeperFeints.count++;
        this.keeperFeints.firstAt??=this.t;
      }
    }
    this.moveKeeper();
    if (this.phase === 'runup' && this.t >= -1e-6) this.strikeBall();
    this.o.world.step();
    for (const hit of this.o.world.hits) this.events.push({ type: 'hit', hit, strength: hit.speed });
    this.observe();
    if (this.phase === 'flight' && this.o.world.outcome) this.finish();
  }

  private emit(type: 'start' | 'step' | 'kick' | 'dive' | 'land' | 'result', strength: number): void { this.events.push({ type, strength }); }

  private tuning(): KickTuning {
    const { cfg, pressure } = this.o, me = this.mine, own = this.technique === me.signature;
    return { window: cfg.window + me.timing, errorScale: cfg.errorScale * (own ? 0.85 : 1) * (1 + pressure * (SHAKY * (1 - me.nerve) - STEADY * me.nerve)), accuracy: me.accuracy, shotPower: me.shotPower + (own ? 0.25 : 0), bend: me.bend };
  }

  /** The actual decision and the same effective timing window used by strike(). CPU or no input has no report. */
  get releaseAnalysis(): ReleaseReport | null {
    return !this.shooterAI && this.command && this.releaseT !== null
      ? releaseReport(this.command.timingError,this.tuning().window) : null;
  }

  private playerShoots(input: Input): void {
    if (this.locked || this.phase === 'flight' || this.phase === 'result') return;
    if (input.look && this.phase === 'runup' && this.t < LOOK_UNTIL && !this.shooter.plan.deception.gaze) this.shooter.plan.deception = { fakeX: input.look * 2.7, gaze: this.mine.tricks, shoulders: this.mine.tricks * 0.8 };
    if (!this.armed || this.t > 1e-6) return;
    if (input.shot) this.lock(input.shot, this.t);
    else if (this.t >= LAST_RELEASE) {
      // Wait for the foot to meet the ball before giving up on a swipe that a slow
      // frame delivers just after the clean window. A flick made before contact
      // still counts (and is marked late); only no flick at all is skied.
      const s = input.pending?.() ?? null;
      if (s) this.lock(s, this.t);
    }
  }

  /** The flick is the decision: kind, side, height and pace are fixed from here on. Without one the ball goes over the bar (`SKIED`). */
  private lock(shot: Shot | null, at: number | null): void {
    const s: Shot = shot ?? { technique: 'inside', aim: { x: 0, y: 0.5 }, power: 0.05, curl: 0 }, { errorScale } = this.o.cfg;
    const help = clamp(errorScale * 2 - 1, 0, 1) * (1 - this.mine.steady), into = (v: number, safe: number) => Math.sign(v) * (Math.min(Math.abs(v), safe) + Math.max(0, Math.abs(v) - safe) * help);
    this.locked = true; this.releaseT = at; this.flickedAt = at === null ? null : this.clock; this.technique = s.technique;
    this.shooter.plan.tell = TECHNIQUES[s.technique].tell;
    this.aim = { x: into(s.aim.x, SAFE.x), y: into(s.aim.y, SAFE.y) };
    this.command = { aim: this.aim, power: s.power, timingError: at === null ? 0.16 : at - IDEAL_RELEASE, technique: s.technique, curl: s.curl };
  }

  private moveShooter(): void {
    const ai = this.shooterAI;
    if (ai) this.technique = ai.technique;
    const input = ai ? { aim: ai.aim, power: ai.power, technique: ai.technique } : { aim: this.aim, power: this.command?.power ?? 0.6, technique: this.technique };
    this.shooter.step(DT, input, this.phase === 'ready');
    const f = this.shooter.footfalls;
    if (this.phase !== 'ready' && this.stepIndex < f.length && this.t >= f[this.stepIndex]!) { this.stepIndex++; this.emit('step', this.stepIndex / f.length); }
  }

  private cpuKeeps(): void {
    if (this.phase === 'ready') return;
    const { world } = this.o, ball = world.ball;
    const a = this.keeperAI!.act(this.t, this.shooter.cues, this.phase === 'flight' ? () => predictCrossing(ball.pos, ball.vel, ball.spin, HANDS_Z) : null);
    if (!a) return;
    if (a.type === 'feint') this.keeper.feint(a.kind, a.dir, a.strength);
    else if (a.type === 'dive') this.dive(a.target, Math.max(MIN_LOAD, this.o.cfg.keeperLoad * this.o.keeper.quick), this.o.cfg.tell);
    else this.keeper.shuffleTo(a.x);
  }

  private dive(target: Vec2, load: number, tell: number): void {
    if (this.keeper.dive || this.phase === 'ready' || this.phase === 'result') return;
    this.keeperCommitT = this.t; this.keeperTarget = { ...target }; this.keeperCommitBeforeContact = this.phase === 'runup';
    // Whoever goes after the strike has seen the pace; before it a keeper can only count on the usual one.
    const late = this.keeperAI && this.phase === 'flight' ? predictCrossing(this.o.world.ball.pos, this.o.world.ball.vel, this.o.world.ball.spin, HANDS_Z) : null;
    this.keeper.commit(target, { load, tell, ...(this.keeperAI ? { maxLoad: 0.5 } : this.o.heavy ? { maxLoad: LOAD.slow + this.o.heavy } : {}), arrive: late ? this.t + late.t : 10.9 / (this.keeperAI ? 23.5 : (this.o.cfg.speed[0] + this.o.cfg.speed[1]) / 2) }, this.keeperAI ? this.o.cfg.cpuHands * (this.shooterAI ? 1 : VERSUS_YOU) : this.o.cfg.handAssist + this.gloves.hands + this.gloves.reach * smooth(1.2, 2.4, Math.abs(target.x)) + this.o.pressure * (this.gloves.nerve - 1) * 0.08);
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
    let ball: Launch;
    if (this.shooterAI) {
      const c = this.shooterAI.command(this.o.pressure);
      this.command = c.command; this.speed = c.speed; this.intended = c.command.aim; ball = c;
    } else {
      if (!this.command) this.lock(null, null);
      if (this.releaseT === null) {
        const to = { x: this.rng.range(-SKIED.x, SKIED.x), y: SKIED.y };
        this.speed = SKIED.speed; this.intended = to; ball = launch('instep', to, SKIED.speed, this.o.playerFoot, 1, 0, this.rng);
      } else { const s = strike(this.command!, this.tuning(), this.rng, this.o.playerFoot, this.runUp); this.speed = s.speed; this.intended = this.command!.aim; ball = s; }
    }
    this.o.world.kick(ball.vel, ball.spin, ball);
    this.face(ball);
    this.phase = 'flight';
    this.emit('kick', this.speed / 28);
  }

  /** Nobody has to do anything to stop a ball that comes straight at a keeper who kept his feet. The same for people and the CPU. */
  private face(ball: Launch): void {
    const at = (z: number) => predictCrossing(this.o.world.ball.pos, ball.vel, ball.spin, z, true, ball.wobble), line = at(0), hands = at(HANDS_Z);
    if (line && hands && Math.abs(line.x) < GOAL_HALF_W && line.y < GOAL_H + BALL_R) this.keeper.meet(hands, this.t + hands.t);
  }

  /** Bookkeeping of what was visible when, for reaction times and feedback. */
  private observe(): void {
    if (this.phase === 'ready') return;
    const { shooter, keeper, t } = this;
    if (this.tellT === null && (this.shooterAI || this.o.human === 'both') && t >= -0.8 && (Math.abs(shooter.cues.hipYaw) > VISIBLE_YAW || t >= -0.2)) this.tellT = t;
    if (this.shooterAI) return;
    const side = readKeeper(keeper.cues);
    if (!this.loadSeen && side !== 0) this.loadSeen = { at: this.clock, side };
  }

  private finish(): void {
    const { world, human } = this.o, outcome = world.outcome!;
    this.phase = 'result';
    const lockT = this.shooterAI ? this.shooterAI.log?.lockedAt ?? SHOOTER_LOCK : this.releaseT ?? LAST_RELEASE;
    const reaction = human === 'keeper' ? this.keeperReaction()
      : this.flickedAt !== null && this.loadSeen && Math.sign(this.aim.x) !== this.loadSeen.side ? (this.flickedAt - this.loadSeen.at) * 1000 : null;
    this.result = {
      outcome, target: { ...this.intended }, crossing: world.crossing ? { ...world.crossing } : null, speed: this.speed,
      keeperTarget: this.keeperTarget, keeperCommitAt: this.keeperCommitT, shooterLockedAt: lockT,
      reactionMs: plausible(reaction),
      timingErrorMs: !this.shooterAI && this.command && this.releaseT !== null ? Math.round(this.command.timingError * 1000) : null,
      decisions: [this.shooterAI?.log, this.keeperAI?.log].flatMap((l) => (l ? [l] : [])),
      ...(human==='keeper'&&this.shooterAI?{keeperFeints:{...this.keeperFeints}}:{}),
      technique: this.technique, runUp: this.runUp, touch: world.firstTouch,
    };
    this.reasons = human ? this.explain(human === 'keeper' ? 'keeper' : 'shooter') : [];
    this.shooter.setMood(outcome === 'goal' ? 'celebrate' : 'dejected');
    this.keeper.setMood(outcome === 'goal' ? 'dejected' : 'celebrate');
    this.emit('result', 1);
  }

  private keeperReaction(): number | null { return this.keeperCommitT !== null && this.tellT !== null ? (this.keeperCommitT - this.tellT) * 1000 : null; }
  /** Why it ended like this, from one side's point of view. */
  explain(role: Role): ReasonCode[] { const { outcome } = this.result!; return role === 'shooter' ? this.explainShot(outcome === 'goal') : this.explainSave(outcome); }
  reactionOf(role: Role): number | null { return role === 'keeper' ? plausible(this.keeperReaction()) : this.result!.reactionMs; }

  private explainShot(goal: boolean): ReasonCode[] {
    const c = this.command!, r = this.result!, w = this.o.cfg.window, end = r.crossing?.x ?? r.target.x, dive = this.keeper.dive;
    if (goal) return [dive && dive.dir !== 0 && dive.dir !== Math.sign(end) ? 'wrongFooted' : dive && c.timingError <= w ? 'beatHim' : 'calmFinish'];
    const out: ReasonCode[] = [];
    if (this.releaseT === null) out.push('noRelease');
    else if (c.timingError > w * 1.3 && r.outcome !== 'saved') out.push('releasedLate');
    if (r.outcome === 'miss' && c.aim.y > GOAL_H - 0.1) out.push('overpowered');
    if (r.outcome === 'saved') out.push(Math.abs(end) < 1.5 ? 'tooCentral' : this.releaseT !== null && this.releaseT < EARLY ? 'releasedEarly' : this.speed < 18.5 ? 'tooWeak' : 'keeperRead');
    else if (!out.length) out.push('frame');
    return out;
  }

  private explainSave(outcome: string): ReasonCode[] {
    const r = this.result!, end = r.crossing?.x ?? r.target.x, d = this.keeper.dive, side = Math.abs(end) < 0.9 ? 0 : Math.sign(end);
    const fake = this.shooter.plan.deception, tell = this.tellT ?? -0.2;
    if (outcome === 'miss' || outcome === 'post') return ['theyMissed'];
    if (outcome === 'saved' && this.shooterAI?.baited && d) return ['baited'];
    if (outcome === 'saved' && r.touch && /^(foot|toe|shin|thigh)/.test(r.touch)) return ['legSave'];
    // Straight at a keeper who stayed on his feet: nothing to explain.
    if (outcome === 'saved' && r.keeperCommitAt === null) return [];
    if (outcome === 'saved' && d?.kind === 'stretch' && (Math.abs(end) > 2.85 || (r.crossing?.y ?? r.target.y) > 1.7)) return ['fingertips'];
    if (outcome === 'saved') return [(r.keeperCommitAt ?? 0) > tell + 0.1 ? 'goodRead' : 'greatReflex'];
    if (!d) return ['stayed'];
    if (d.dir !== side && d.start < r.shooterLockedAt) return ['divedEarly'];
    if (d.dir !== side) return [fake.gaze > 0 && Math.sign(fake.fakeX) === d.dir ? 'fooled' : d.dir === 0 ? 'stayed' : 'wrongWay'];
    return [d.reach > this.arrival() + 0.05 ? 'tooLate' : 'justShort'];
  }
  /** seconds after contact at which the ball reached the keeper's plane (approximation from its speed) */
  private arrival(): number { return 11.3 / Math.max(8, this.speed * 0.93); }
}
