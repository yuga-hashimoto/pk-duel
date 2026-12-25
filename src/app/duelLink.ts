import type { ApiError, QueueMsg } from '../core/account';
import { DuelClient } from '../core/duel/client';
import { PROTOCOL, type ServerMsg } from '../core/duel/protocol';
import type { PkWorld } from '../core/world';
import { socketUrl } from './club';

export type LinkState = { at: 'seeking'; code: string | null } | { at: 'playing' } | { at: 'failed'; why: ApiError };
const RETRY = 1200, GIVE_UP = 14_000, TRIES = 3;

/** The sockets of one match: queue, then room, with a new try whenever the line breaks. */
export class DuelLink {
  readonly client: DuelClient;
  private queue: WebSocket | null = null; private room: WebSocket | null = null; private where: { id: string; ticket: string } | null = null; private closed = false; private lostAt: number | null = null; private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(world: PkWorld, private readonly token: string, private readonly tell: (s: LinkState) => void) {
    this.client = new DuelClient(world, (m) => { if (this.room?.readyState === WebSocket.OPEN) this.room.send(JSON.stringify(m)); }, () => performance.now());
  }
  private later(ms: number, f: () => void): void { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) f(); }, ms); this.timers.add(t); }

  seek(mode: 'ranked' | 'friend', code = ''): void {
    this.tell({ at: 'seeking', code: null }); this.ask(mode, code, TRIES);
  }
  /** The line may break before the server has said anything, for example when a slow phone was busy for longer than the server waits for a hello: then ask again. */
  private ask(mode: 'ranked' | 'friend', code: string, left: number): void {
    let heard = false; const q = (this.queue = new WebSocket(socketUrl('/api/queue')));
    q.onopen = () => q.send(JSON.stringify({ token: this.token, mode, code, protocol: PROTOCOL }));
    q.onmessage = (e) => { let m: QueueMsg; try { m = JSON.parse(String(e.data)) as QueueMsg; } catch { return; } heard = true; if (m.k === 'waiting') this.tell({ at: 'seeking', code: m.code ?? null }); else if (m.k === 'fail') this.fail(m.why); else { this.where = m; this.enter(); } };
    q.onclose = () => { if (this.where || this.closed) return; if (heard || left <= 0) this.fail('offline'); else this.later(RETRY, () => this.ask(mode, code, left - 1)); };
  }
  private fail(why: ApiError): void { if (this.closed) return; this.close(); this.tell({ at: 'failed', why }); }

  private enter(): void {
    const { id, ticket } = this.where!, s = (this.room = new WebSocket(socketUrl(`/api/room/${id}`)));
    s.onopen = () => { this.lostAt = null; s.send(JSON.stringify({ ticket })); for (let i = 0; i < 6; i++) this.later(60 + i * 180, () => this.client.ping()); this.beat(s); this.tell({ at: 'playing' }); };
    s.onmessage = (e) => { let m: ServerMsg; try { m = JSON.parse(String(e.data)) as ServerMsg; } catch { return; } this.client.receive(m); };
    s.onclose = () => {
      if (this.closed || this.client.end || this.room !== s) return;
      this.lostAt ??= performance.now(); if (performance.now() - this.lostAt > GIVE_UP) this.fail('offline'); else this.later(RETRY, () => this.enter());
    };
  }
  private beat(s: WebSocket): void { this.later(2500, () => { if (this.room !== s || s.readyState !== WebSocket.OPEN) return; this.client.ping(); this.beat(s); }); }
  get broken(): boolean { return this.lostAt !== null; }
  leave(): void { if (this.room?.readyState === WebSocket.OPEN && !this.client.end) this.room.send('{"k":"leave"}'); this.close(); }
  emote(i: number): void { if (this.room?.readyState === WebSocket.OPEN) this.room.send(JSON.stringify({ k: 'emote', i })); }
  close(): void { this.closed = true; this.timers.forEach(clearTimeout); this.timers.clear(); this.queue?.close(); this.room?.close(); }
}
