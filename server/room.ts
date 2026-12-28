import {currentRoomProtocol} from './catalog';
import { DurableObject } from 'cloudflare:workers';
import type { RoomHello } from '../src/core/account';
import type { PlayerInfo, Reward, Seat, ServerMsg } from '../src/core/duel/protocol';
import { DuelTable } from '../src/core/duel/table';
import { initPhysics, PkWorld } from '../src/core/world';
import { random } from './accounts';
import type { Env } from './index';

export interface Opening { protocol:number;weekly?: number; players: readonly [PlayerInfo, PlayerInfo]; tickets: readonly [string, string]; cpu: Seat | null; friendly: boolean; stake: number }
/** The matches at one table have names of their own, so that each is booked once. */
export const matchId = (room: string, n: number): string => (n ? `${room}#${n}` : room);

/** ms the line stays open after the last word, for somebody whose connection was down at the end; longer than their phone keeps trying */
const KEEP = 20_000;

/** One match: gives the rules in core/duel/room.ts a clock, sockets and a place to report to. */
export class Room extends DurableObject<Env> {
  private table: DuelTable | null = null; private opening: Opening | null = null; private ended = false; private readonly sockets: [WebSocket | null, WebSocket | null] = [null, null];

  async open(o: Opening): Promise<void> {
    if(!currentRoomProtocol(o.protocol))throw Error('outdated room protocol');
    if (this.opening) return;
    this.opening = o; await initPhysics(); const world = new PkWorld(), id = this.ctx.id.toString();
    const { cpu, friendly, stake, weekly } = o, hub = () => this.env.HUB.get(this.env.HUB.idFromName('hub'));
    this.table = new DuelTable(world, o.players, {
      now: () => Date.now(), random, after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); },
      send: (s, m) => this.send(s, m),
      finished: async (n, players, r) => { const [a, b] = await hub().settle(matchId(id, n), players, r, { cpu, friendly, stake, weekly,protocol:o.protocol }); return [a, b] as [Reward | null, Reward | null]; },
      renew: async (n, players, maxStake) => { const next = await hub().renew(matchId(id, n), players, { cpu, stake, maxStake,protocol:o.protocol }); return next === 'coins' ? next : [next[0], next[1]] as [PlayerInfo, PlayerInfo]; },
      closed: () => { setTimeout(() => { for (const s of this.sockets) s?.close(1000, 'over'); this.table = null; this.ended = true; world.dispose(); }, KEEP); },
    }, { cpu, friendly, stake, ...(weekly !== undefined ? { weekly, first:0 } : {}) });
  }
  /** False after a restart: a match lives in memory only. */
  live(): boolean { return this.opening !== null && !this.ended; }
  private send(s: Seat, m: ServerMsg): void { try { this.sockets[s]?.send(JSON.stringify(m)); } catch { /* the close event follows */ } }

  fetch(req: Request): Response {
    if (req.headers.get('upgrade') !== 'websocket' || !this.table) return new Response(null, { status: 410 });
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]; ws.accept(); let seat: Seat | null = null;
    const late = setTimeout(() => ws.close(1008, 'hello'), 5000);
    ws.addEventListener('message', (e) => {
      if (seat !== null) { if (this.sockets[seat] === ws) this.table?.message(seat, e.data); return; }
      let hello:Partial<RoomHello>={};try{hello=JSON.parse(String(e.data).slice(0,200)) as Partial<RoomHello>;}catch{/* refused below */}
      if(!hello||!currentRoomProtocol(hello.protocol)){clearTimeout(late);ws.close(1008,'old');return;}
      const ticket=hello.ticket;
      const i = this.opening!.tickets.findIndex((t) => t === ticket); clearTimeout(late);
      if (i < 0 || i === this.opening!.cpu || !this.table) { ws.close(1008, 'ticket'); return; }
      seat = i as Seat; const old = this.sockets[seat]; this.sockets[seat] = ws; old?.close(1000, 'again'); this.table.join(seat);
    });
    const gone = () => { clearTimeout(late); if (seat !== null && this.sockets[seat] === ws) { this.sockets[seat] = null; this.table?.drop(seat); } };
    ws.addEventListener('close', gone); ws.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }
}

