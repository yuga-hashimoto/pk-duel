import type { KickSim } from '../session';
import type { RunUp } from '../types';
import type { PkWorld } from '../world';
import { DuelKick, ROLE_OF, type Move, type Stamped } from './duelKick';
import { LAST_INPUT, lastShot } from './timeline';
import { other, setupOf, type ClientMsg, type KickSpec, type PlayerInfo, type Seat, type ServerMsg } from './protocol';

export type Match = Extract<ServerMsg, { k: 'match' }>;
type Verdict = Extract<ServerMsg, { k: 'verdict' }>;

/** One player's view of a match: keeps the server's clock, simulates the current kick, and corrects it when news arrive. No rendering. */
export class DuelClient {
  match: Match | null = null; spec: KickSpec | null = null; go: { at: number; runUp: RunUp } | null = null; verdict: Verdict | null = null; end: Extract<ServerMsg, { k: 'end' }> | null = null;
  scored: Extract<ServerMsg, { k: 'state' }>['scored'] = []; kick: DuelKick | null = null; awayUntil: number | null = null;
  /** after the end: who wants another match */ again: Extract<ServerMsg, { k: 'again' }> | null = null;
  /** round trip, ms */ rtt = 0;
  onChange: ((m: ServerMsg) => void) | null = null;
  private offset = 0; private best = Infinity;

  constructor(private readonly world: PkWorld, private readonly send: (m: ClientMsg) => void, private readonly clock: () => number) {}

  /** the server's time */
  now(): number { return this.clock() + this.offset; }
  get seat(): Seat { return this.match!.seat; }
  get shooting(): boolean { return this.spec?.shooter === this.match?.seat; }
  get sim(): KickSim | null { return this.kick?.sim ?? null; }
  get me(): PlayerInfo { return this.match!.players[this.seat]; }
  get rival(): PlayerInfo { return this.match!.players[other(this.seat)]; }
  /** Server-confirmed kicks, always from this player's side of the scoreboard. */
  scoreRows() {
    const row = (mine: boolean) => this.scored.filter((k) => (k.seat === this.seat) === mine).map((k) => k.goal);
    return { you: row(true), cpu: row(false) };
  }
  turnOf(seat: Seat): number { return this.scored.filter((k) => k.seat === seat).length; }
  /** Several times at the beginning, then now and then. */
  ping(): void { this.send({ k: 'ping', c: this.clock() }); }

  receive(m: ServerMsg): void {
    switch (m.k) {
      case 'pong': { const rtt = this.clock() - m.c; if (rtt <= this.best * 1.15) { this.best = Math.min(this.best, rtt); this.offset = m.s + rtt / 2 - this.clock(); } this.rtt = rtt; break; }
      case 'match': if (this.end) this.renew(); this.match = m; this.awayUntil = null; if (this.best === Infinity) this.offset = m.now - this.clock(); break;
      case 'kick': this.verdict = null; this.go = null; this.spec = m.spec; this.stand(); break;
      case 'go': if (m.n === this.spec?.n) this.begin(m.at, m.runUp); break;
      case 'move': if (m.n === this.spec?.n) this.kick?.add(m.m); break;
      case 'state': {
        // What was done while the line was down is not lost: the server hears it now.
        const mine = this.go && this.kick && m.spec && m.spec.n === this.spec?.n ? this.kick.log.filter((x) => (ROLE_OF[x.move.k] === 'shooter') === this.shooting && !m.moves.some((y) => y.move.k === x.move.k)) : [];
        // A kick that is judged and known stays as it is; anything else of another kick is over.
        const judged = !!m.spec && this.verdict?.n === m.spec.n;
        if (m.spec && m.spec.n !== this.spec?.n) { this.verdict = null; this.go = null; }
        if (m.spec && !m.go) this.go = null;
        this.scored = m.scored; this.spec = m.spec;
        if (m.spec && !judged) { if (m.go) { this.begin(m.go.at, m.go.runUp); m.moves.forEach((x) => this.kick!.add(x)); for (const x of mine) { this.kick!.add(x); this.send({ k: 'move', n: m.spec.n, m: x }); } } else this.stand(); }
        break;
      }
      case 'verdict': if (m.n === this.spec?.n) { if (this.go && this.kick) this.kick.settle([...m.moves, ...this.late(this.kick)]); this.verdict = m; this.scored = m.scored; } break;
      case 'away': if (m.seat !== this.match?.seat) this.awayUntil = m.until; break;
      case 'end': this.end = m; break;
      case 'again': this.again = m; break;
    }
    this.onChange?.(m);
  }

  /** Another match against the same person: nothing of the last one counts any more. */
  private renew(): void { this.end = this.verdict = this.spec = this.go = this.kick = this.again = this.awayUntil = null; this.scored = []; }
  /** Asks for another match. */
  want(maxStake?: number): void { this.send({ k: 'again', ...(maxStake===undefined ? {} : {maxStake}) }); }

  /** Moves after the last useful moment are not judged, but whoever dived too late still sees themselves dive. */
  private late(k: DuelKick): Stamped[] { const last = k.line.stepOf(LAST_INPUT); return k.log.filter((m) => m.step > last); }

  private setup() { const { match, spec } = this; const s = spec!.shooter, turn = this.turnOf(s) - (this.scored.length > spec!.n ? 1 : 0); return setupOf(match!.players, spec!, turn, match!.cpu); }
  /** Both wait. */
  private stand(): void { this.world.reset(); this.kick = new DuelKick(this.world, this.setup(), true); }
  private begin(at: number, runUp: RunUp): void { this.go = { at, runUp }; this.world.reset(); this.kick = new DuelKick(this.world, { ...this.setup(), runUp }); }

  canStart(): boolean { return !!this.spec && !this.go && this.shooting && this.now() >= this.spec.opens; }
  start(): void { if (this.canStart()) this.send({ k: 'start', n: this.spec!.n }); }
  /** seconds since the first step, negative before it */
  get elapsed(): number { return this.go ? (this.now() - this.go.at) / 1000 : -1; }
  /** Applied here at once, on the other side as soon as it gets there. `ago`: seconds since it happened */
  act(move: Move, ago = 0): void {
    if (!this.go || !this.kick) return;
    const { line } = this.kick, due = Math.min(this.kick.step, Math.max(0, line.stepAt(this.elapsed - ago)));
    // A swipe that a slow frame delivers just after the last moment still is the kick.
    const step = move.k === 'shot' ? Math.min(due, lastShot(line)) : due, m = { step, move };
    this.kick.add(m); this.send({ k: 'move', n: this.spec!.n, m });
  }
  /** Brings the picture to the present. */
  advance(real: number, each?: (s: KickSim) => void, before?: (s: KickSim) => void): void {
    if (!this.kick) return;
    if (!this.go) { this.kick.advance(this.kick.step + Math.max(0, Math.round(real * 120)), each, before); return; }
    this.kick.advance(Math.min(this.kick.step + 60, this.kick.line.stepAt(this.elapsed)), each, before);
  }
  /** 0..1 between the last step and the next one, for smooth drawing. */
  get between(): number { const { kick } = this; if (!kick || !this.go) return 1; const a = kick.line.realAt(kick.step), b = kick.line.realAt(kick.step + 1); return Math.min(1, Math.max(0, (this.elapsed - a) / (b - a))); }
  /** Position of the ball in the server's version, t seconds after the strike; null before it, and once the server's path has ended. */
  tracked(t: number): { x: number; y: number; z: number } | null {
    const tr = this.verdict?.track; if (!tr || tr.length < 6 || t < 0 || t * 30 > tr.length / 3 - 1) return null;
    const f = Math.min(tr.length / 3 - 1.001, t * 30), i = Math.floor(f), k = f - i, v = (j: number) => (tr[i * 3 + j]! + (tr[i * 3 + 3 + j]! - tr[i * 3 + j]!) * k) / 100;
    return { x: v(0), y: v(1), z: v(2) };
  }
}

