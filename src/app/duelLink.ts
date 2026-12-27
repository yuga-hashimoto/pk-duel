import type { ApiError, QueueHello, QueueMsg } from '../core/account';
import { DuelClient } from '../core/duel/client';
import { PROTOCOL, type ServerMsg } from '../core/duel/protocol';
import type { PkWorld } from '../core/world';
import { socketUrl } from './club';

export type LinkState = { at: 'seeking'; code: string | null } | { at: 'playing' } | { at: 'failed'; why: ApiError } | /** the match is over and so is the line: no rematch */ { at: 'gone' };
export type Seek = Pick<QueueHello, 'mode' | 'code' | 'venue' | 'maxStake' | 'target'>;
const RETRY = 1200, GIVE_UP = 14_000, TRIES = 3;

/** The sockets of one match: queue, then room, with a new try whenever the line breaks. */
export class DuelLink {
  readonly client: DuelClient;
  private queue: WebSocket | null = null; private room: WebSocket | null = null; private where: { id: string; ticket: string } | null = null; private closed = false; private lostAt: number | null = null; private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(world: PkWorld, private readonly token: string, private readonly tell: (s: LinkState) => void) {
    this.client = new DuelClient(world, (m) => { if (this.room?.readyState === WebSocket.OPEN) this.room.send(JSON.stringify(m)); }, () => performance.now());
  }
  private later(ms: number, f: () => void): void { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) f(); }, ms); this.timers.add(t); }

  seek(what: Seek): void {
    if(this.closed||this.queue||this.where)return;
    this.tell({ at: 'seeking', code: null }); this.ask(what, TRIES);
  }
  /** The line may break before the server has said anything, for example when a slow phone was busy for longer than the server waits for a hello: then ask again. */
  private ask(what: Seek, left: number): void {
    if(this.closed||this.queue||this.where)return;
    let heard = false; const q = (this.queue = new WebSocket(socketUrl('/api/queue')));
    const current=()=>!this.closed&&this.queue===q&&q.readyState===WebSocket.OPEN&&!this.where;
    q.onopen = () => {if(current())q.send(JSON.stringify({ token: this.token, ...what, protocol: PROTOCOL } satisfies QueueHello));};
    q.onmessage = (e) => { if(!current())return;let m: QueueMsg; try { m = JSON.parse(String(e.data)) as QueueMsg; } catch { return; } heard = true; if (m.k === 'waiting') this.tell({ at: 'seeking', code: m.code ?? null }); else if (m.k === 'fail') this.fail(m.why); else { this.where = m; this.enter(); } };
    q.onclose = () => { if(this.queue!==q)return;this.queue=null;if (this.where || this.closed) return; if (heard || left <= 0) this.fail('offline'); else this.later(RETRY, () => this.ask(what, left - 1)); };
  }
  private fail(why: ApiError): void { if (this.closed) return; this.close(); this.tell({ at: 'failed', why }); }

  private enter(): void {
    if(this.closed||this.room||!this.where)return;
    const { id, ticket } = this.where, s = (this.room = new WebSocket(socketUrl(`/api/room/${id}`)));
    const current=()=>!this.closed&&this.room===s&&s.readyState===WebSocket.OPEN;
    s.onopen = () => { if(!current())return;this.lostAt = null; s.send(JSON.stringify({ ticket })); for (let i = 0; i < 6; i++) this.later(60 + i * 180, () => {if(current())this.client.ping();}); this.beat(s); this.tell({ at: 'playing' }); };
    s.onmessage = (e) => { if(!current())return;let m: ServerMsg; try { m = JSON.parse(String(e.data)) as ServerMsg; } catch { return; } this.client.receive(m); };
    s.onclose = () => {
      if (this.closed || this.room !== s) return; this.room=null;if (this.client.end) { this.tell({ at: 'gone' }); return; }
      this.lostAt ??= performance.now(); if (performance.now() - this.lostAt > GIVE_UP) this.fail('offline'); else this.later(RETRY, () => this.enter());
    };
  }
  private beat(s: WebSocket): void { this.later(2500, () => { if (this.room !== s || s.readyState !== WebSocket.OPEN) return; this.client.ping(); this.beat(s); }); }
  get broken(): boolean { return this.lostAt !== null; }
  leave(): void { if (this.room?.readyState === WebSocket.OPEN && !this.client.end) this.room.send('{"k":"leave"}'); this.close(); }
  emote(i: number): void { if (this.room?.readyState === WebSocket.OPEN) this.room.send(JSON.stringify({ k: 'emote', i })); }
  close(): void { this.closed = true; this.timers.forEach(clearTimeout); this.timers.clear(); this.queue?.close(); this.room?.close(); }
}

