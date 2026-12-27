import type { PkWorld } from '../world';
import { other, parseClient, type PlayerInfo, type Seat, type ServerMsg } from './protocol';
import { DuelRoom, type MatchReport, type RoomIo, type RoomOptions } from './room';
import type { Reward } from './protocol';

export interface TableIo extends Omit<RoomIo, 'finished'> {
  /** called once per match; `n` counts the matches at this table from 0 */
  finished(n: number, players: readonly [PlayerInfo, PlayerInfo], r: MatchReport): Promise<readonly [Reward | null, Reward | null]>;
  /** both want another match: takes the stakes and brings the teams up to date, or says that somebody cannot pay */
  renew(n: number, players: readonly [PlayerInfo, PlayerInfo], maxStake: readonly [number, number]): Promise<readonly [PlayerInfo, PlayerInfo] | 'coins'>;
  /** nobody will play here any more */
  closed(): void;
  /** whether the CPU wants another match; by default it is a coin toss */
  wantsAgain?: () => boolean;
}
/** ms: how long the answer to "another one?" may take, and the longest time a CPU pretends to think about it; chance of accepting a rematch */
export const AGAIN = { wait: 20_000, cpu: 1_800, accept: 0.55 } as const;

/** Two people and as many matches as both of them want. Each match is a `DuelRoom`; this remembers who is there and who wants more. */
export class DuelTable {
  room: DuelRoom; private booking = false; private maxStake: [number, number] = [0, 0]; private n = 0; private wants: [boolean, boolean] = [false, false]; private readonly here: [boolean, boolean] = [false, false]; private open = true; private asking = false; private renewing = false; private stop: (() => void) | null = null; private readonly o: RoomOptions;

  constructor(private readonly world: PkWorld, private players: readonly [PlayerInfo, PlayerInfo], private readonly io: TableIo, o: RoomOptions) { this.o = { ...o, seen: [] }; this.room = this.deal({}); }

  private deal(more: Partial<RoomOptions>): DuelRoom {
    const n = this.n, { players, io } = this;
    const room = new DuelRoom(this.world, players, {
      now: () => io.now(), after: (ms, f) => io.after(ms, f), random: () => io.random(), send: (s, m) => io.send(s, m),
      finished: async (r) => { this.booking = true; this.ask(r.reason === 'score' ? null : other(r.winner)); try { return await io.finished(n, players, r); } finally { this.booking = false; void this.deal2(); } },
    }, { ...this.o, ...more });
    return room;
  }
  private tell(why?: 'left' | 'coins'): void { for (const s of [0, 1] as const) if (s !== this.o.cpu && this.here[s]) this.io.send(s, { k: 'again', wants: this.wants, open: this.open, ...(why ? { why } : {}) } satisfies ServerMsg); }

  /** The match is over: from now on both may ask for another one. */
  private ask(gone: Seat | null): void {
    this.asking = true; if (this.o.weekly !== undefined) this.open = false; this.maxStake = [0, 0]; this.wants = [false, false]; this.stop?.(); this.stop = this.io.after(AGAIN.wait, () => this.close());
    if (this.o.weekly !== undefined) { this.io.after(0, () => this.tell()); return; }
    if (gone !== null) { this.open = false; this.io.after(0, () => this.tell('left')); return; }
    const { cpu } = this.o; if (cpu !== null) {
      const accepts = this.io.wantsAgain ? this.io.wantsAgain() : this.io.random() < AGAIN.accept;
      const delay = AGAIN.cpu * (0.35 + this.io.random() * 0.65);
      this.io.after(delay, () => {
        if (!this.asking || !this.open) return;
        if (!accepts) { this.close('left'); return; }
        this.wants[cpu] = true; this.tell(); void this.deal2();
      });
    }
  }
  private close(why?: 'left' | 'coins'): void { if (!this.asking) return; this.open = false; this.tell(why); this.stop?.(); this.stop = null; this.io.closed(); }

  join(seat: Seat): void { this.here[seat] = true; this.room.join(seat); if (this.asking && this.open) this.tell(); }
  drop(seat: Seat): void { this.here[seat] = false; if (this.asking && this.open && !this.renewing) { this.open = false; this.tell('left'); } this.room.drop(seat); }
  message(seat: Seat, text: unknown): void {
    if (!this.asking) { this.room.message(seat, text); return; }
    const m = parseClient(text); if (!m) return;
    if (m.k === 'ping') this.io.send(seat, { k: 'pong', c: m.c, s: this.io.now() });
    if (m.k === 'emote') for (const s of [0, 1] as const) if (s !== this.o.cpu && this.here[s]) this.io.send(s, { k: 'emote', seat, i: m.i });
    if (m.k === 'again' && this.open && !this.wants[seat]) { this.maxStake[seat] = m.maxStake ?? 0; this.wants[seat] = true; this.tell(); void this.deal2(); }
  }
  /** Both said yes: the one who kicked second begins. */
  private async deal2(): Promise<void> {
    if (!this.wants[0] || !this.wants[1] || this.renewing || this.booking || !this.open) return;
    this.renewing = true; const first = other(this.room.first);
    let next: Awaited<ReturnType<TableIo['renew']>>; try { next = await this.io.renew(this.n + 1, this.players, this.maxStake); } catch (e) { console.error('no rematch', e); next = 'coins'; }
    this.renewing = false; if (next === 'coins') { this.close('coins'); return; }
    this.stop?.(); this.stop = null; this.asking = false; this.wants = [false, false]; this.n++; this.players = next; this.room = this.deal({ first, known: true });
    for (const s of [0, 1] as const) if (s !== this.o.cpu && this.here[s]) this.room.join(s);
  }
}

