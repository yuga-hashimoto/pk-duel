import { beforeAll, describe, expect, it } from 'vitest';
import { STARTER_CARDS, STARTERS, takerProfile } from '../cards';
import { LAST_RELEASE } from '../constants';
import { FORMS } from '../motion/forms';
import { Rng } from '../rng';
import { initPhysics, PkWorld } from '../world';
import { DuelClient } from './client';
import { KeeperPerson, TakerPerson } from './people';
import { other, takerAt, type ClientMsg, type PlayerInfo, type Seat, type ServerMsg } from './protocol';
import { PACE, type MatchReport } from './room';
import { AGAIN, DuelTable } from './table';
import { LAST_INPUT } from './timeline';

const player = (id: string, rating = 1000): PlayerInfo => ({ id, name: id, rating, squad: STARTERS, levels: STARTER_CARDS });
let worlds: PkWorld[];
beforeAll(async () => { await initPhysics(); worlds = [new PkWorld(), new PkWorld(), new PkWorld()]; });

/** Two phones and a server in one process, with a clock that we turn by hand. */
class Net {
  t = 1_000_000; private q: { at: number; f: () => void; off: boolean }[] = []; readonly rng: Rng;
  readonly table: DuelTable; get room() { return this.table; } poor = false; closed = false; booked: number[] = []; clients: (DuelClient | null)[] = [null, null]; report: MatchReport | null = null; line = [true, true]; readonly heard: ServerMsg[][] = [[], []];
  constructor(readonly o: { delay?: number; jitter?: number; seed?: number; cpu?: Seat | null; skew?: number; stake?: number; weekly?: number; again?: boolean; settle?: Promise<void> } = {}) {
    this.rng = new Rng(o.seed ?? 1);
    this.table = new DuelTable(worlds[2]!, [player('a'), player('b', 1200)], {
      now: () => this.t, after: (ms, f) => this.after(ms, f), random: () => this.rng.next(),
      send: (s, m) => { const json = JSON.stringify(m); this.after(this.lag(), () => { if (this.line[s]) { const x = JSON.parse(json) as ServerMsg; this.heard[s]!.push(x); this.clients[s]?.receive(x); } }); },
      finished: async (n, _, r) => { this.report = r; this.booked.push(n); if(o.settle)await o.settle; const rest = { rating: 1000, streak: 0, bonus: 0, card: null, rookie: null, piggy: 1 }; return [{ coins: 1, delta: 1, ...rest }, { coins: 2, delta: -1, ...rest }]; },
      renew: async (_, players) => (this.poor ? 'coins' : [{ ...players[0], rating: players[0].rating + 7 }, players[1]]),
      closed: () => { this.closed = true; },
      ...(o.again === undefined ? {} : { wantsAgain: () => o.again! }),
    }, { cpu: o.cpu ?? null, friendly: false, stake: o.stake ?? 0, weekly:o.weekly });
  }
  private lag() { return (this.o.delay ?? 0) + this.rng.next() * (this.o.jitter ?? 0); }
  after(ms: number, f: () => void) { const e = { at: this.t + ms, f, off: false }; this.q.push(e); return () => { e.off = true; }; }
  connect(s: Seat) {
    this.line[s] = true; const skew = s ? this.o.skew ?? 0 : 0;
    const c = (this.clients[s] = new DuelClient(worlds[s]!, (m: ClientMsg) => { const text = JSON.stringify(m); this.after(this.lag(), () => { if (this.line[s]) this.room.message(s, text); }); }, () => this.t + skew));
    this.after(this.lag(), () => this.room.join(s)); for (let i = 0; i < 5; i++) this.after(50 + i * 120, () => c.ping());
    const beat = () => { if (this.clients[s] !== c) return; c.ping(); this.after(1500, beat); }; this.after(1500, beat); return c;
  }
  drop(s: Seat) { this.line[s] = false; this.clients[s] = null; this.after(this.lag(), () => this.room.drop(s)); }
  get over() { return this.table.room.over; }
  /** Runs for so many ms, or to the end of the match; `each` is called on every 8 ms frame. */
  run(ms: number, each?: () => void, on = false) {
    for (const end = this.t + ms; this.t < end && (on || !this.over); this.t += 8) {
      for (;;) { const due = this.q.filter((e) => e.at <= this.t && !e.off).sort((a, b) => a.at - b.at)[0]; if (!due) break; due.off = true; due.f(); }
      this.q = this.q.filter((e) => !e.off); for (const c of this.clients) c?.advance(0.008); each?.();
    }
    if (on) return;
    for (const e of this.q.filter((x) => !x.off).sort((a, b) => a.at - b.at)) if (this.over && e.at < this.t + 500) { e.off = true; e.f(); }
  }
  /** Delivers what is still on its way. */
  flush() { for (const e of this.q.filter((x) => !x.off).sort((a, c) => a.at - c.at)) if (e.at < this.t + 500) { e.off = true; e.f(); } for (const e of this.q.filter((x) => !x.off)) if (e.at < this.t + 500) { e.off = true; e.f(); } }
}
/** Lets the promise of the booked result settle. */
const tick = () => new Promise((r) => setTimeout(r, 0));
/** Plays both sides like people would. */
function people(n: Net, only?: Seat) {
  const minds = new Map<string, TakerPerson | KeeperPerson>();
  return () => n.clients.forEach((c, s) => {
    if (!c?.spec || !c.kick || c.verdict || (only !== undefined && s !== only)) return;
    if (!c.go) { if (c.canStart() && c.now() > c.spec.opens + 400) { c.start(); } return; }
    const key = `${s}:${c.spec.n}`; if (!minds.has(key)) minds.set(key, c.shooting ? new TakerPerson('watch', c.spec.n * 31 + s, 0) : new KeeperPerson(c.spec.n % 2 ? 'late' : 'read', c.spec.n * 17 + s, 0));
    if (c.sim!.t < 0.12) { const m = minds.get(key)!.act(c.sim!, c.elapsed); if (m) c.act(m); }
  });
}

describe('a match over the network', () => {
  for (const [delay, jitter, skew] of [[0, 0, 0], [40, 20, 3500], [110, 60, -90_000], [150, 40, 12]] as const) it(`ends the same on both screens with ${delay}-${delay + jitter} ms each way`, async () => {
    const n = new Net({ delay, jitter, seed: delay + 3, skew }), a = n.connect(0), b = n.connect(1), play = people(n); let compared = 0; const seen = new Set<number>();
    n.run(400_000, () => {
      play();
      if (a.verdict && b.verdict && a.verdict.n === b.verdict.n && a.sim?.result && b.sim?.result && !seen.has(a.verdict.n)) {
        seen.add(a.verdict.n); compared++;
        expect(a.sim.result.outcome).toBe(a.verdict.outcome); expect(b.sim.result.outcome).toBe(b.verdict.outcome);
        expect(a.sim.result).toEqual(b.sim.result); expect(a.sim.o.shooter.id).toBe(b.sim.o.shooter.id);
      }
    });
    await Promise.resolve(); await Promise.resolve();
    expect(n.over).toBe(true); expect(compared).toBeGreaterThanOrEqual(6); expect(n.report!.reason).toBe('score');
    expect(n.report!.score[n.report!.winner]).toBeGreaterThan(n.report!.score[other(n.report!.winner)]);
    expect(a.scoreRows()).toEqual({ you: b.scoreRows().cpu, cpu: b.scoreRows().you });
    expect([a.scoreRows().you, a.scoreRows().cpu].map((row) => row.filter(Boolean).length)).toEqual(n.report!.score);
    // The late moves really took part: nobody's flick or dive was thrown away.
    expect(n.heard[0]!.filter((m) => m.k === 'verdict').every((m) => m.k === 'verdict' && m.moves.some((x) => x.move.k === 'shot'))).toBe(true);
  }, 30000);

  it('is finished by the taker’s patience when nobody touches the screen', async () => {
    const n = new Net({ delay: 30 }); n.connect(0); n.connect(1); n.run(PACE.teams + PACE.kick + PACE.patience + 6000);
    expect(n.clients[0]!.scored.length).toBe(1); expect(n.over).toBe(false);
  });

  it('whoever dives too late concedes, and still sees themselves dive', () => {
    const n = new Net({ delay: 40, seed: 4 }); n.connect(0); n.connect(1); let dived = false, seen: { judged: boolean; shown: boolean } | null = null;
    n.run(PACE.teams + PACE.kick + 6000, () => {
      const taker = n.clients.find((c) => c?.spec && c.shooting), keeper = n.clients.find((c) => c?.spec && !c.shooting); if (!taker || !keeper || seen) return;
      if (taker.canStart()) taker.start(); if (!taker.go || !keeper.go) return;
      const s = taker.sim!; if (s.armed && !s.locked && s.t > -0.3) taker.act({ k: 'shot', shot: { technique: 'inside', aim: { x: -2.5, y: 0.6 }, power: 0.6, curl: 0 } });
      if (!dived && keeper.sim!.t > LAST_INPUT + 0.06) { dived = true; keeper.act({ k: 'dive', x: 3, y: 1 }); }
      if (keeper.verdict) seen = { judged: keeper.verdict.moves.some((m) => m.move.k === 'dive'), shown: keeper.sim!.keeper.dive !== null };
    });
    expect(dived).toBe(true); expect(seen).toEqual({ judged: false, shown: true });
  }, 20000);

  it('against the CPU needs only one person', async () => {
    const n = new Net({ delay: 60, jitter: 20, cpu: 1, seed: 5 }), a = n.connect(0), play = people(n, 0); let same = true;
    n.run(400_000, () => { play(); if (a.verdict && a.sim?.result) same &&= a.sim.result.outcome === a.verdict.outcome; });
    expect(n.over).toBe(true); expect(same).toBe(true); expect(n.report!.kicks).toBeGreaterThanOrEqual(6);
  }, 30000);
});

describe('trouble', () => {
  /** One kick whose taker swipes at `at`; `each` is told both sides. */
  const oneKick = (n: Net, at: number, each?: (taker: DuelClient, seat: Seat) => void) => {
    const shot = { technique: 'instep', aim: { x: 2.4, y: 0.7 }, power: 0.7, curl: 0 } as const; let swiped = false, verdict: DuelClient['verdict'] = null; n.connect(0); n.connect(1);
    n.run(PACE.teams + PACE.kick + 9000, () => {
      const seat = n.clients.findIndex((c) => c?.spec && c.shooting) as Seat, c = n.clients[seat]; if (!c || verdict) return;
      if (c.canStart()) c.start();
      if (c.go) { each?.(c, seat); if (!swiped && c.sim!.t > at) { swiped = true; c.act({ k: 'shot', shot }); } }
      if (n.clients.every((x) => x!.verdict && x!.sim!.result)) { verdict = c.verdict; expect(n.clients[0]!.sim!.result).toEqual(n.clients[1]!.sim!.result); expect(c.sim!.chosen).toBe(true); expect(c.sim!.result!.technique).toBe('instep'); }
    });
    expect(swiped).toBe(true); expect(verdict).toMatchObject({ n: 0 }); expect(verdict!.moves.filter((m) => m.move.k === 'shot')).toHaveLength(1);
  };
  it('a swipe that a slow frame delivers just after the last moment is still the kick', () => { for (const seed of [1, 2, 3]) oneKick(new Net({ delay: 40, seed }), LAST_RELEASE + 0.03); }, 20_000);
  it('a swipe made while the line was down is not lost', () => {
    const n = new Net({ delay: 30, seed: 3 }); let state = 0;
    oneKick(n, -0.35, (c, seat) => {
      if (!state && c.sim!.t > -0.45) { state = 1; n.line[seat] = false; n.room.drop(seat); n.after(260, () => { n.line[seat] = true; n.room.join(seat); }); }
    });
    expect(state).toBe(1);
  }, 20_000);
  it('a short loss of the connection is forgiven, in the middle of a kick', () => {
    const n = new Net({ delay: 40, seed: 8 }); n.connect(0); n.connect(1); const play = people(n);
    n.run(PACE.teams + PACE.kick + 1800, play); expect(n.clients[0]!.go).not.toBeNull();
    n.drop(1); n.run(3000, play); expect(n.clients[0]!.awayUntil).not.toBeNull();
    const b = n.connect(1); n.run(400, play); expect(n.clients[0]!.awayUntil).toBeNull(); expect(b.scored.length).toBe(n.clients[0]!.scored.length); expect(b.spec?.n).toBe(n.clients[0]!.spec?.n);
    n.run(400_000, play); expect(n.report!.reason).toBe('score');
  }, 30000);
  it('whoever stays away loses, whoever leaves loses at once', () => {
    const n = new Net({ delay: 20 }); n.connect(0); n.connect(1); n.run(12_000, people(n)); n.drop(0); n.run(PACE.away + 500, people(n)); expect(n.report).toMatchObject({ winner: 1, reason: 'left' });
    const m = new Net(); m.connect(0); m.connect(1); m.run(9000); m.room.message(1, '{"k":"leave"}'); expect(m.report).toMatchObject({ winner: 0, reason: 'left' });
  }, 30000);
  it('whoever comes after the end is told the result', async () => {
    const early = new Net(); early.connect(0); early.run(300); early.room.message(0, '{"k":"leave"}'); await tick(); early.connect(1); early.run(8); early.flush();
    expect(early.clients[1]!.end).toMatchObject({ winner: 1, reason: 'left', reward: { coins: 2 } });
    const n = new Net({ delay: 20 }); n.connect(0); n.connect(1); n.run(12_000, people(n)); n.drop(1); n.run(200); n.room.message(0, '{"k":"leave"}'); await tick(); const b = n.connect(1); n.flush();
    expect(b.end).toMatchObject({ winner: 1, reason: 'left' }); expect(b.scored).toEqual(n.clients[0]!.scored);
  });
  it('a rival who never arrives does not block the other', () => { const n = new Net(); n.connect(0); n.run(PACE.away + 200); expect(n.report).toMatchObject({ winner: 0, reason: 'absent' }); });
  it('rubbish, moves of the other role, the future and the distant past change nothing', () => {
    const n = new Net({ seed: 2 }); const c = n.connect(0); n.connect(1); n.run(PACE.teams + PACE.kick + 500); const spec = c.spec!, s = spec.shooter, k = other(s);
    for (const x of [undefined, 7, '', '{', 'null', '[]', '{"k":"move"}', '{"k":"start"}', '{"k":"start","n":3}', 'x'.repeat(9999), `{"k":"move","n":0,"m":{"step":1e99,"move":{"k":"dive","x":1,"y":1}}}`]) n.room.message(s, x);
    n.room.message(k, `{"k":"start","n":0}`); n.run(300); expect(c.go).toBeNull();
    n.room.message(s, `{"k":"start","n":0}`); n.run(1500); expect(c.go).not.toBeNull();
    const move = (seat: Seat, step: number, m: object) => n.room.message(seat, JSON.stringify({ k: 'move', n: 0, m: { step, move: m } }));
    const dive = { k: 'dive', x: 99, y: -4 }, moves = () => (n.heard[s]!.filter((m) => m.k === 'move'));
    move(s, 100, dive); move(k, 5000, dive); move(k, -3, dive); move(k, 100, { k: 'dive', x: 'a', y: 1 }); n.run(40); expect(moves()).toHaveLength(0);
    move(k, 10, dive); move(k, 150, dive); n.run(40); expect(moves()).toHaveLength(1); const got = moves()[0]!; if (got.k === 'move') { expect(got.m.step).toBeGreaterThan(60); expect(got.m.move).toEqual({ k: 'dive', x: 3.6, y: 0.16 }); }
  });
});

describe('a line that goes silent', () => {
  /** both play, the first kick is on its way; then nothing of seat 1 gets through, although the socket stays open */
  const start = (o: ConstructorParameters<typeof Net>[0] = {}) => {
    const n = new Net({ delay: 40, seed: 8, ...o }), a = n.connect(0), b = o.cpu === undefined ? n.connect(1) : null, play = people(n);
    n.run(PACE.teams + PACE.kick + 1800, play); return { n, a, b, play };
  };
  const ends = (n: Net) => n.heard[0]!.filter((m) => m.k === 'away' || m.k === 'end');
  it('is marked after four seconds without a word, and has lost after ten', async () => {
    const { n, a, play } = start(); n.line[1] = false; const from = n.t;
    n.run(PACE.silent - 1700, play); expect(a.awayUntil).toBeNull();
    n.run(2000, play); expect(a.awayUntil).not.toBeNull(); expect(a.awayUntil! - from).toBeLessThanOrEqual(PACE.lost + 50); expect(a.awayUntil! - from).toBeGreaterThan(PACE.lost - 1600);
    n.run(PACE.lost - (n.t - from) - 1600, play); expect(n.over).toBe(false);
    n.run(1800, play); await tick(); n.flush(); expect(n.report).toMatchObject({ winner: 0, reason: 'left' }); expect(ends(n).at(-1)).toMatchObject({ k: 'end', winner: 0 });
  }, 30_000);
  it('comes back with a message, learns where the match stands, and plays it to the end', async () => {
    const { n, a, b, play } = start(); n.line[1] = false; n.run(6500, play); expect(a.awayUntil).not.toBeNull(); expect(n.over).toBe(false);
    n.line[1] = true; const heard = n.heard[1]!.length; n.run(1700, play);
    expect(n.heard[1]!.slice(heard).some((m) => m.k === 'state')).toBe(true); expect(a.awayUntil).toBeNull(); expect(b!.scored).toEqual(b!.scored.slice(0, a.scored.length)); expect(b!.spec?.n).toBe(a.spec?.n);
    n.run(400_000, play); await tick(); n.flush(); expect(n.report!.reason).toBe('score'); expect(b!.end).toMatchObject({ reason: 'score' }); expect(a.scored.length).toBe(b!.scored.length);
  }, 40_000);
  it('may close the socket and join again; a closed one has ten seconds', async () => {
    const { n, a, play } = start(); n.drop(1); n.run(PACE.lost - 1500, play); expect(n.over).toBe(false);
    n.connect(1); n.run(1000, play); expect(a.awayUntil).toBeNull(); n.run(PACE.lost, play); expect(n.over).toBe(false);
    n.drop(1); n.run(PACE.lost + 200, play); await tick(); expect(n.report).toMatchObject({ winner: 0, reason: 'left' });
  }, 30_000);
  it('costs nobody anything when both are gone', async () => {
    const { n, play } = start({ stake: 50 }); n.line[0] = false; n.run(900, play); n.line[1] = false; n.run(PACE.lost + 200, play); await tick();
    expect(n.report).toMatchObject({ reason: 'absent' }); expect(n.report!.kicks).toBeGreaterThanOrEqual(0); expect(n.booked).toEqual([0]);
  }, 30_000);
  it('always loses against the CPU', async () => {
    const { n, play } = start({ cpu: 1 }); n.line[0] = false; n.run(PACE.lost + 200, play); await tick();
    expect(n.report).toMatchObject({ winner: 1, reason: 'left' });
  }, 30_000);
  it('is not suspected of a phone that asks only every two and a half seconds', () => {
    const n = new Net({ delay: 150, jitter: 60 }); const ask = (s: Seat) => n.room.message(s, '{"k":"ping","c":1}'); n.room.join(0); n.room.join(1);
    let next = n.t; n.run(30_000, () => { if (n.t >= next) { next += 2600; ask(0); ask(1); } });
    expect(n.heard[0]!.some((m) => m.k === 'away' && m.until !== null)).toBe(false);
  });
});

describe('the run-up', () => {
  it('comes from the card of the taker: the server ignores what a client asks for', () => {
    const n = new Net({ seed: 2 }); const c = n.connect(0); n.connect(1); n.run(PACE.teams + PACE.kick + 500);
    const s = c.spec!.shooter, form = takerProfile(takerAt(c.match!.players[s], 0)).form, want = FORMS[form].runUp;
    n.room.message(s, JSON.stringify({ k: 'start', n: 0, runUp: want === 'long' ? 'short' : 'long' })); n.run(600);
    for (const x of n.clients) { expect(x!.go!.runUp).toBe(want); expect([x!.sim!.runUp, x!.sim!.form]).toEqual([want, form]); }
  });
});

describe('another match', () => {
  const messages = (n: Net, s: Seat, k: ServerMsg['k']) => n.heard[s]!.filter((m) => m.k === k);
  /** Lets time and promises go on after the end of a match. */
  const on = async (n: Net, ms: number, each?: () => void) => { for (let i = 0; i < 10; i++) { n.run(ms / 10, each, true); await tick(); } };
  it('delivers fixed greetings even before the second player joins and limits repeated messages',()=>{
    const n=new Net(), a=n.connect(0);n.run(100);
    n.room.message(0,JSON.stringify({k:'emote',i:4,preset:'goodGame'})); // reject before result without consuming greeting cooldown
    n.room.message(0,JSON.stringify({k:'emote',i:0,preset:'hello'}));
    n.room.message(0,JSON.stringify({k:'emote',i:2,preset:'challenge'}));
    n.connect(1);n.run(100);
    expect(messages(n,0,'emote')).toEqual([{k:'emote',seat:0,i:0,preset:'hello'}]);
    expect(messages(n,1,'emote')).toEqual([{k:'emote',seat:0,i:0,preset:'hello'}]);
    n.room.message(1,JSON.stringify({k:'emote',i:2,preset:'challenge'}));n.run(100);
    expect(messages(n,0,'emote')).toHaveLength(2);expect(a.spec).toBeNull();
  });
  it('starts the CPU decision only after slow result booking and honours an early invitation',async()=>{
    let release!:()=>void;const settle=new Promise<void>(r=>release=r);
    const n=new Net({cpu:1,seed:5,again:true,settle}),a=n.connect(0);n.run(400000,people(n,0));
    await on(n,AGAIN.cpu+200);expect(a.end).toBeNull();expect(a.again).toBeNull();
    release();await on(n,200);expect(a.end).not.toBeNull();expect(a.again).toMatchObject({wants:[false,false],open:true});
    a.want();await on(n,300);expect(a.again).toMatchObject({wants:[true,false],open:true});
    await on(n,AGAIN.cpu+200);expect(a.end).toBeNull();expect(a.match).not.toBeNull();
  },30000);
  it('begins as soon as both want it, and the other one kicks first', async () => {
    const n = new Net({ delay: 30, seed: 6, stake: 50 }), a = n.connect(0), b = n.connect(1); n.run(400_000, people(n)); await on(n, 400); expect(a.end).not.toBeNull(); const first = n.table.room.first, kicks = messages(n, 0, 'kick').length;
    n.room.message(0,JSON.stringify({k:'emote',i:4,preset:'rematch'})); await on(n,100);
    expect(messages(n,0,'emote')).toEqual([{k:'emote',seat:0,i:4,preset:'rematch'}]);
    expect(messages(n,1,'emote')).toEqual([{k:'emote',seat:0,i:4,preset:'rematch'}]);
    n.room.message(1,JSON.stringify({k:'emote',i:4,preset:'goodGame'}));await on(n,100);
    expect(messages(n,0,'emote')).toHaveLength(2);expect(messages(n,1,'emote')).toHaveLength(2);
    expect(messages(n,0,'emote').at(-1)).toEqual({k:'emote',seat:1,i:4,preset:'goodGame'});
    expect(a.again).toMatchObject({wants:[false,false]});
    a.want(); await on(n, 300); expect(b.again).toMatchObject({ wants: [true, false], open: true }); expect(a.match!.stake).toBe(50); b.want(); await on(n, 300);
    expect(n.table.room.first).toBe(other(first)); for (const c of [a, b]) { expect(c.end).toBeNull(); expect(c.scored).toEqual([]); expect(c.match!.players[0].rating).toBe(1007); }
    await on(n, PACE.known + 200); expect(messages(n, 0, 'kick').length).toBe(kicks + 1); expect(a.spec).toMatchObject({ n: 0, shooter: other(first) });
    n.run(400_000, people(n)); await on(n, 400); expect(n.booked).toEqual([0, 1]); expect(a.end!.reason).toBe('score'); expect(a.scored).toEqual(b.scored);
  }, 40_000);
  it('comes from a CPU when it wants one, and never against the will of the player', async () => {
    const n = new Net({ cpu: 1, seed: 5, again: true }), a = n.connect(0); n.run(400_000, people(n, 0)); await on(n,200); await on(n, AGAIN.cpu + 200); expect(a.again).toMatchObject({ wants: [false, true] }); expect(a.end).not.toBeNull();
    const kicks = () => messages(n, 0, 'kick').map((m) => (m.k === 'kick' ? m.spec.seen?.length ?? 0 : -1)), first = kicks(); expect(first).toEqual(first.map((_, i) => i)); // it remembers every kick of yours
    a.want(); await on(n, 100); expect(a.end).toBeNull(); expect(a.match).not.toBeNull(); await on(n, PACE.known + 200); expect(kicks()).toEqual([...first, first.length]); // and still does in the next match
  }, 30_000);
  it('does not echo any reaction after the CPU leaves or reserve another stake',async()=>{
    const n=new Net({cpu:1,seed:5,again:false}),a=n.connect(0);n.run(400000,people(n,0));await on(n,200);await on(n,AGAIN.cpu+200);
    expect(a.end?.reason).toBe('score');expect(a.again).toMatchObject({open:false,why:'left'});
    n.room.message(0,JSON.stringify({k:'emote',i:0,preset:'hello'}));await on(n,100);
    expect(messages(n,0,'emote')).toEqual([]);
    await on(n,1500);n.room.message(0,JSON.stringify({k:'emote',i:4}));await on(n,100);
    expect(messages(n,0,'emote')).toEqual([]);
    await on(n,1500);n.room.message(0,JSON.stringify({k:'emote',i:4,preset:'rematch'}));await on(n,100);
    expect(messages(n,0,'emote')).toEqual([]);
    await on(n,1500);n.room.message(0,JSON.stringify({k:'emote',i:4,preset:'goodGame'}));await on(n,100);
    expect(messages(n,0,'emote')).toEqual([]);
    a.want();await on(n,300);expect(n.booked).toEqual([0]);expect(a.end).not.toBeNull();
  },30000);
  it('closes the farewell chat for the remaining person when their opponent leaves after rematch expiry',async()=>{
    const n=new Net({seed:6,stake:50}),a=n.connect(0);n.connect(1);n.run(400000,people(n));await on(n,400);
    expect(a.end?.reason).toBe('score');await on(n,AGAIN.wait+300);
    expect(a.again).toMatchObject({open:false});expect(a.again?.why).toBeUndefined();
    n.room.message(0,JSON.stringify({k:'emote',i:4,preset:'goodGame'}));await on(n,100);
    expect(messages(n,0,'emote')).toHaveLength(1);expect(messages(n,1,'emote')).toEqual([{k:'emote',seat:0,i:4,preset:'goodGame'}]);
    n.drop(1);await on(n,100);
    expect(a.again).toMatchObject({open:false,why:'left'});
    await on(n,1500);n.room.message(0,JSON.stringify({k:'emote',i:4}));await on(n,100);
    expect(messages(n,0,'emote')).toHaveLength(1);a.want();await on(n,300);expect(n.booked).toEqual([0]);
  },30000);
  it('does not come when somebody left, waited too long or cannot pay', async () => {
    const left = new Net(); left.connect(0); const b = left.connect(1); left.run(9000); left.room.message(0, '{"k":"leave"}'); await on(left, 100); expect(b.again).toMatchObject({ open: false, why: 'left' }); b.want(); await on(left, AGAIN.wait + 100); expect(left.booked).toEqual([0]); expect(left.closed).toBe(true);
    const end = () => { const n = new Net({ cpu: 1, seed: 5, again: true }); n.connect(0); n.run(400_000, people(n, 0)); return n; };
    const late = end(); await on(late,200); await on(late, AGAIN.wait + 300); expect(late.clients[0]!.again!.open).toBe(false); expect(late.closed).toBe(true); late.clients[0]!.want(); await on(late, 300); expect(late.clients[0]!.end).not.toBeNull();
    const poor = end(); poor.poor = true; await on(poor,200); await on(poor, AGAIN.cpu + 200); poor.clients[0]!.want(); await on(poor, 200); expect(poor.clients[0]!.again).toMatchObject({ open: false, why: 'coins' });
    poor.room.message(0,JSON.stringify({k:'emote',i:4,preset:'goodGame'}));await on(poor,100);
    expect(messages(poor,0,'emote')).toEqual([{k:'emote',seat:0,i:4,preset:'goodGame'}]);
    const no = new Net({ cpu: 1, seed: 5, again: false }); const observer = no.connect(0); no.run(400_000, people(no, 0)); await on(no,200); await on(no, AGAIN.cpu + 200); expect(observer.again).toMatchObject({ open: false, why: 'left' }); expect(no.closed).toBe(true);
  }, 60_000);
});


it('weekly challenge always judges exactly five kicks for each side', async()=>{
  const n=new Net({cpu:1,weekly:3000});
  const c=n.connect(0); n.run(400000,people(n,0)); await tick(); n.flush();
  expect(n.report?.kicks).toBe(10);
  expect(c.scored.filter(k=>k.seat===0)).toHaveLength(5);
  expect(c.scored.filter(k=>k.seat===1)).toHaveLength(5);
  expect(n.report?.reason).toBe('score');
},120000);

it('online CPU never learns a phantom central aim or dive from an unaccepted action', () => {
  const n = new Net({ cpu: 1, seed: 5 }); n.connect(0);
  n.run(100_000);
  const kicks = n.heard[0]!.filter((m) => m.k === 'kick');
  expect(kicks.length).toBeGreaterThan(2);
  expect(kicks.every(m => (m.spec.seen?.length ?? 0) === 0)).toBe(true);
}, 30_000);

it.each(['shooter', 'keeper'] as const)('online CPU learns only accepted %s decisions when the other role never acts', role => {
  const n = new Net({ cpu: 1, seed: 5 }); const c = n.connect(0);
  const play = people(n, 0);
  n.run(150_000, () => { if (c.spec && c.shooting === (role === 'shooter')) play(); });
  const kicks = n.heard[0]!.filter(m => m.k === 'kick');
  const seen = kicks.flatMap(m => m.spec.seen ?? []);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every(k => Number.isInteger(k) && (role === 'shooter' ? k >= 0 && k < 6 : k >= 6 && k < 12))).toBe(true);
}, 30_000);
