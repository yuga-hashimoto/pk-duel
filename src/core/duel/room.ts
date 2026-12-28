import { createShootout, KICKS_EACH, nextTeam, recordKick, stakes, winnerOf, type Shootout, type Team } from '../match';
import { cardOf, type TakerCard } from '../cards';
import { trait } from '../stats';
import type { RunUp } from '../types';
import type { PkWorld } from '../world';
import { DuelKick, ROLE_OF, type Stamped } from './duelKick';
import { EMOTE_GAP, other, parseClient, setupOf, takerAt, type EndReason, type KickSpec, type PlayerInfo, type Reward, type Seat, type ServerMsg } from './protocol';
import { LAST_INPUT, lastShot } from './timeline';

export interface RoomIo {
  now(): number;
  /** runs f later; returns a function that cancels it */
  after(ms: number, f: () => void): () => void;
  send(seat: Seat, m: ServerMsg): void;
  random(): number;
  /** called once; the answer is what each player gets for the match */
  ended?(r: MatchReport): void;
  finished(r: MatchReport): Promise<readonly [Reward | null, Reward | null]>;
}
export interface Tally { goals: number; saves: number; signature: number }
export interface MatchReport { winner: Seat; reason: EndReason; tally: readonly [Tally, Tally]; score: readonly [number, number]; kicks: number }

/** ms: introduction of the teams, of each kick, patience with a taker, notice before the first step, pause after a verdict */
export const PACE = { teams: 7000, /** the same, for two who have just played each other */ known: 3000, kick: 1600, patience: 9000, notice: 260, after: 2400, away: 15000 } as const;
/** How old a move may be when it arrives, and how long the server waits for the last ones. */
export const LAG = { move: 0.4, last: 0.2, early: 0.05 } as const;
const SEEN = 20, TRACK = 4; // every fourth step: 30 per second
/** steps of the ball's path that are still sent after the verdict: a save or the frame sends it a long way, and everybody watches */
const ROLL = 300;
const team = (s: Seat): Team => (s === 0 ? 'you' : 'cpu'), seatOf = (t: Team): Seat => (t === 'you' ? 0 : 1);

export interface RoomOptions { weekly?: number; cpu: Seat | null; friendly: boolean; /** coins each side has put in */ stake?: number; /** who kicks first; otherwise chance decides */ first?: Seat; /** they have just played each other */ known?: boolean; /** the memory of the CPU, which goes on from match to match */ seen?: number[] }
/** One match, run by the server: turns, clock, inputs, verdicts. Knows nothing about sockets or accounts. */
export class DuelRoom {
  private so: Shootout; private spec: KickSpec | null = null; private go: { at: number; runUp: RunUp } | null = null; private kick: DuelKick | null = null; private moves: Stamped[] = [];
  private readonly here: [boolean, boolean]; private readonly awayUntil: [(() => void) | null, (() => void) | null] = [null, null];
  private readonly tally: [Tally, Tally] = [{ goals: 0, saves: 0, signature: 0 }, { goals: 0, saves: 0, signature: 0 }];
  private readonly seen: number[];
  private readonly lastEmote: [number, number] = [-Infinity, -Infinity];
  private readonly greeting: [Extract<ServerMsg, {k:'emote'}>|null, Extract<ServerMsg, {k:'emote'}>|null] = [null,null];
  private timer: (() => void) | null = null; private started = false; over = false; private result: readonly [ServerMsg, ServerMsg] | null = null;

  constructor(private readonly world: PkWorld, private readonly players: readonly [PlayerInfo, PlayerInfo], private readonly io: RoomIo, readonly o: RoomOptions) {
    this.seen = o.seen ?? []; this.so = createShootout(team(o.first ?? (io.random() < 0.5 ? 0 : 1))); this.here = [o.cpu === 0, o.cpu === 1];
    // Somebody who never arrives must not keep the other one waiting.
    for (const s of [0, 1] as const) if (s !== o.cpu) this.awayUntil[s] = io.after(PACE.away, () => this.gone(s));
  }

  private all(m: ServerMsg): void { for (const s of [0, 1] as const) if (s !== this.o.cpu && this.here[s]) this.io.send(s, m); }
  private later(ms: number, f: () => void): void { this.timer?.(); this.timer = this.io.after(ms, () => { this.timer = null; if (!this.over) f(); }); }
  private get scored() { return this.so.kicks.map((k) => ({ seat: seatOf(k.team), goal: k.scored })); }

  private opening(seat: Seat): ServerMsg { return { k: 'match', seat, players: this.players, cpu: this.o.cpu, friendly: this.o.friendly, stake: this.o.stake ?? 0, now: this.io.now() }; }
  get first(): Seat { return seatOf(this.so.first); }
  /** A player connected, or came back. */
  join(seat: Seat): void {
    if (seat === this.o.cpu) return;
    if (this.over) { this.late(seat); return; }
    this.here[seat] = true; this.awayUntil[seat]?.(); this.awayUntil[seat] = null;
    this.io.send(seat, this.opening(seat));
    if (this.started) { this.io.send(seat, { k: 'state', scored: this.scored, spec: this.spec, go: this.go, moves: this.moves }); this.io.send(other(seat), { k: 'away', seat, until: null }); }
    if (!this.spec && this.greeting[other(seat)]) this.io.send(seat, this.greeting[other(seat)]!);
    if (!this.started && this.here[0] && this.here[1]) { this.started = true; this.later(this.o.known ? PACE.known : PACE.teams, () => this.nextKick()); }
  }
  /** Somebody comes after the end: they still learn how it went, now or as soon as the result is booked. */
  private late(seat: Seat): void {
    this.here[seat] = true;
    this.io.send(seat, this.opening(seat)); this.io.send(seat, { k: 'state', scored: this.scored, spec: null, go: null, moves: [] });
    if (this.result) this.io.send(seat, this.result[seat]);
  }
  /** The connection broke. The match goes on without them for a while. */
  drop(seat: Seat): void {
    if (this.over || !this.here[seat] || seat === this.o.cpu) return;
    this.here[seat] = false; this.awayUntil[seat]?.(); this.awayUntil[seat] = this.io.after(PACE.away, () => this.gone(seat));
    this.all({ k: 'away', seat, until: this.io.now() + PACE.away });
  }
  private gone(seat: Seat): void { if (!this.over && !this.here[seat]) void this.end(other(seat), this.started ? 'left' : 'absent'); }

  message(seat: Seat, text: unknown): void {
    const m = parseClient(text); if (!m || this.over || !this.here[seat] || seat === this.o.cpu) return;
    if (m.k === 'ping') { this.io.send(seat, { k: 'pong', c: m.c, s: this.io.now() }); return; }
    if (m.k === 'leave') { void this.end(other(seat), 'left'); return; }
    if (m.k === 'emote') { if(m.preset==='goodGame')return; const now = this.io.now(); if (now - this.lastEmote[seat] < EMOTE_GAP) return; this.lastEmote[seat] = now; const reaction = {...m, seat}; if (!this.spec) this.greeting[seat] = reaction; this.all(reaction); return; }
    if (m.k === 'again' || !this.spec || m.n !== this.spec.n) return;
    if (m.k === 'start') { if (seat === this.spec.shooter && !this.go && this.io.now() >= this.spec.opens - 60) this.runUp(); return; }
    this.move(seat, m.m);
  }

  private nextKick(): void {
    const fixed = this.o.weekly !== undefined, t = fixed ? (this.so.kicks.length % 2 ? 'cpu' : 'you') : nextTeam(this.so)!, stake = fixed ? null : stakes(this.so), now = this.io.now(), opens = now + PACE.kick;
    this.spec = { n: this.so.kicks.length, shooter: seatOf(t), seed: fixed ? (Math.imul(this.o.weekly!, 16777619) ^ Math.imul(this.so.kicks.length + 1, 2654435761)) >>> 0 : Math.floor(this.io.random() * 4294967296), pressure: stake === 'must' ? 1 : stake === 'win' ? 0.7 : this.so.kicks.length >= KICKS_EACH * 2 ? 0.8 : 0, opens, closes: opens + PACE.patience, ...(this.o.cpu !== null && this.seen.length ? { seen: this.seen.slice(-SEEN) } : {}) };
    this.go = null; this.kick = null; this.moves = [];
    this.all({ k: 'kick', spec: this.spec });
    if (this.o.cpu === this.spec.shooter) this.later(PACE.kick + 500 + this.io.random() * 1300, () => this.runUp()); else this.later(PACE.kick + PACE.patience, () => this.runUp());
  }
  private get turn(): number { return this.so.kicks.filter((k) => k.team === team(this.spec!.shooter)).length; }

  private runUp(): void {
    const setup = setupOf(this.players, this.spec!, this.turn, this.o.cpu), { runUp } = setup, at = this.io.now() + PACE.notice; this.go = { at, runUp };
    this.world.reset(); this.kick = new DuelKick(this.world, setup);
    this.all({ k: 'go', n: this.spec!.n, at, runUp });
    const { line } = this.kick;
    this.later(PACE.notice + (line.realAt(line.stepOf(LAST_INPUT)) + LAG.last) * 1000, () => this.judge());
  }

  private move(seat: Seat, m: Stamped): void {
    const { go, kick } = this; if (!go || !kick) return;
    const role = ROLE_OF[m.move.k], mine = seat === this.spec!.shooter ? 'shooter' : 'keeper';
    if (role !== mine || this.moves.filter((x) => x.move.k === m.move.k).length >= (m.move.k === 'feint' ? 3 : 1)) return;
    const real = (this.io.now() - go.at) / 1000, newest = kick.line.stepAt(real + LAG.early), oldest = kick.line.stepAt(real - LAG.move);
    if (m.step > newest || m.step < 0 || m.step > kick.line.stepOf(LAST_INPUT)) return; // from the future, or too late to matter
    // However late it gets here: a taker who chose has chosen, and the kick must not turn into one that nobody chose.
    const s: Stamped = { step: m.move.k === 'shot' ? Math.min(Math.max(m.step, oldest), lastShot(kick.line)) : Math.max(m.step, oldest), move: m.move };
    this.moves.push(s);
    const to = other(seat); if (to !== this.o.cpu && this.here[to]) this.io.send(to, { k: 'move', n: this.spec!.n, m: s });
  }

  private judge(): void {
    const { kick, spec } = this; if (!kick || !spec) return;
    kick.settle(this.moves);
    const track: number[] = [], strike = kick.line.stepOf(0);
    const note = () => { if (kick.step >= strike && (kick.step - strike) % TRACK === 0) track.push(...[this.world.ball.pos.x, this.world.ball.pos.y, this.world.ball.pos.z].map((v) => Math.round(v * 100))); };
    kick.finish(note);
    const verdictStep = kick.step; kick.advance(verdictStep + ROLL, note);
    const r = kick.sim.result!, goal = r.outcome === 'goal', taker = takerAt(this.players[spec.shooter], this.turn);
    const a = this.tally[spec.shooter], b = this.tally[other(spec.shooter)];
    if (goal) { a.goals++; if ((cardOf(taker) as TakerCard).signature === r.technique) a.signature++; } else if (r.outcome === 'saved') b.saves++;
    // The CPU learns from what you did, as it does without a connection: the same corner every time must not work for ever.
    if (this.o.weekly === undefined && this.o.cpu !== null) {
      const role = spec.shooter === this.o.cpu ? 'keeper' : 'shooter';
      // The authoritative simulation decides whether the input was accepted.
      // Keep the wire format unchanged: only real decisions become numeric traits.
      const observed = role === 'shooter'
        ? Number.isFinite(r.timingErrorMs) && Number.isFinite(r.target.x) && Number.isFinite(r.target.y)
        : r.keeperTarget !== null && Number.isFinite(r.keeperTarget.x) && Number.isFinite(r.keeperTarget.y)
          && Number.isFinite(r.keeperCommitAt) && Number.isFinite(r.shooterLockedAt);
      if (observed) this.seen.push(trait({ ...r, role }));
    }
    this.so = this.o.weekly === undefined ? recordKick(this.so, goal) : {...this.so,kicks:[...this.so.kicks,{team:team(spec.shooter),scored:goal}]};
    this.all({ k: 'verdict', n: spec.n, outcome: r.outcome, moves: kick.log, track, scored: this.scored });
    // The pictures still have to catch up with the verdict.
    const shown = this.go!.at + kick.line.realAt(verdictStep) * 1000 - this.io.now(), w = this.o.weekly === undefined ? winnerOf(this.so) : this.so.kicks.length === 10 ? (this.tally[0].goals + this.tally[0].saves >= this.tally[1].goals + this.tally[1].saves ? 'you' : 'cpu') : null;
    this.kick = null;
    this.later(Math.max(0, shown) + PACE.after, () => { if (w) void this.end(seatOf(w), 'score'); else this.nextKick(); });
  }

  private async end(winner: Seat, reason: EndReason): Promise<void> {
    if (this.over) return;
    this.over = true; this.timer?.(); this.awayUntil.forEach((c) => c?.());
    const goals = (s: Seat) => this.scored.filter((k) => k.seat === s && k.goal).length;
    let reward: readonly [Reward | null, Reward | null] = [null, null];
    const report: MatchReport = { winner, reason, tally: this.tally, score: [goals(0), goals(1)], kicks: this.so.kicks.length };
    try { reward = await this.io.finished(report); } catch (e) { console.error('match result was not stored', e); }
    const result = [{ k: 'end', winner, reason, reward: reward[0], ...(this.o.weekly !== undefined && reason==='score' ? {weeklyScore:this.tally[0].goals+this.tally[0].saves} : {}) }, { k: 'end', winner, reason, reward: reward[1] }] as const; this.result = result;
    for (const s of [0, 1] as const) if (s !== this.o.cpu && this.here[s]) this.io.send(s, result[s]);
    this.io.ended?.(report);
  }
}

