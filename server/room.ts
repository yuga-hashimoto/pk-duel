import { DurableObject } from 'cloudflare:workers';
import type { RoomHello } from '../src/core/account';
import type { PlayerInfo, Reward, Seat, ServerMsg } from '../src/core/duel/protocol';
import { DuelRoom } from '../src/core/duel/room';
import { initPhysics, PkWorld } from '../src/core/world';
import { random } from './accounts';
import type { Env } from './index';

export interface Opening { players: readonly [PlayerInfo, PlayerInfo]; tickets: readonly [string, string]; cpu: Seat | null; friendly: boolean }

/** ms the result stays available for somebody whose connection was down at the end; longer than their phone keeps trying */
const KEEP = 20_000;

/** One match: gives the rules in core/duel/room.ts a clock, sockets and a place to report to. */
export class Room extends DurableObject<Env> {
  private match: DuelRoom | null = null; private opening: Opening | null = null; private readonly sockets: [WebSocket | null, WebSocket | null] = [null, null];

  async open(o: Opening): Promise<void> {
    if (this.opening) return;
    this.opening = o; await initPhysics(); const world = new PkWorld(), id = this.ctx.id.toString();
    this.match = new DuelRoom(world, o.players, {
      now: () => Date.now(), random, after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); },
      send: (s, m) => this.send(s, m),
      finished: async (r) => {
        setTimeout(() => { for (const s of this.sockets) s?.close(1000, 'over'); this.match = null; world.dispose(); }, KEEP);
        const [a, b] = await this.env.HUB.get(this.env.HUB.idFromName('hub')).settle(id, o.players, r, { cpu: o.cpu, friendly: o.friendly }); return [a, b] as [Reward | null, Reward | null];
      },
    }, { cpu: o.cpu, friendly: o.friendly });
  }
  private send(s: Seat, m: ServerMsg): void { try { this.sockets[s]?.send(JSON.stringify(m)); } catch { /* the close event follows */ } }

  fetch(req: Request): Response {
    if (req.headers.get('upgrade') !== 'websocket' || !this.match) return new Response(null, { status: 410 });
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]; ws.accept(); let seat: Seat | null = null;
    const late = setTimeout(() => ws.close(1008, 'hello'), 5000);
    ws.addEventListener('message', (e) => {
      if (seat !== null) { if (this.sockets[seat] === ws) this.match?.message(seat, e.data); return; }
      let ticket: unknown; try { ticket = (JSON.parse(String(e.data).slice(0, 200)) as RoomHello).ticket; } catch { /* refused below */ }
      const i = this.opening!.tickets.findIndex((t) => t === ticket); clearTimeout(late);
      if (i < 0 || i === this.opening!.cpu || !this.match) { ws.close(1008, 'ticket'); return; }
      seat = i as Seat; const old = this.sockets[seat]; this.sockets[seat] = ws; old?.close(1000, 'again'); this.match.join(seat);
    });
    const gone = () => { clearTimeout(late); if (seat !== null && this.sockets[seat] === ws) { this.sockets[seat] = null; this.match?.drop(seat); } };
    ws.addEventListener('close', gone); ws.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }
}
