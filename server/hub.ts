import { DurableObject } from 'cloudflare:workers';
import type { ApiError, QueueHello, QueueMsg } from '../src/core/account';
import { PROTOCOL, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import type { MatchReport } from '../src/core/duel/room';
import { Accounts, hex, random } from './accounts';
import { ODDS_SHOWN, VENUES, venueOf, type Venue } from '../src/core/economy';
import { houseTeam } from './house';
import { adCallback, KEYS_URL } from './admob';
import { syncPurchases, webhook } from './revenuecat';
import { matchId } from './room';
import type { Env } from './index';

interface Waiting { id: string; ws: WebSocket; me: PlayerInfo; code: string | null; venue: Venue | null; stop: ReturnType<typeof setTimeout> }
/** ms to look for a person, to wait for a friend, and for the first word on a new line; slow phones freeze for some seconds while they draw the first picture */
const LOOK = 6000, FRIEND = 300_000, HELLO = 12_000;
/** Phones of one network often share an address, so this only stops floods. */
const JOINS = 100, JOIN_WINDOW = 3_600_000;
const json = (v: unknown, status = 200) => Response.json(v, { status });
const fail = (why: ApiError, status: number) => json({ error: why }, status);

/** The one place that knows everybody: accounts, table, and who is looking for a match. */
export class Hub extends DurableObject<Env> {
  private readonly accounts: Accounts;
  private waiting: Waiting[] = [];
  private joins = new Map<string, { n: number; until: number }>();
  private keys: { at: number; all: Record<string, string> } | null = null;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.accounts = new Accounts(ctx.storage.sql); }

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.slice(5);
    try {
      if (path === 'queue') return this.queue(req);
      if (path === 'admob' && req.method === 'GET') return (await adCallback(this.accounts, new URL(req.url).search.slice(1), await this.googleKeys(), this.env.ADMOB_UNITS ?? '')) ? json({ ok: true }) : fail('bad', 400);
      if (path === 'revenuecat' && req.method === 'POST') return this.refunds(req);
      const body = req.method === 'POST' ? await this.body(req) : {}; if (!body) return fail('bad', 400);
      if (path === 'join' && req.method === 'POST') return this.mayJoin(req.headers.get('cf-connecting-ip') ?? '') ? json(await this.accounts.join(body.name)) : fail('busy', 429);
      const id = await this.accounts.auth(req.headers.get('authorization')?.replace(/^Bearer /, '')); if (!id) return fail('auth', 401);
      // Waits for RevenueCat; booking what it says is safe to run twice.
      if (path === 'sync' && req.method === 'POST') return json(await syncPurchases(this.accounts, id, this.env.REVENUECAT_KEY, this.env.TEST_STORE === '1'));
      return this.member(id, `${req.method} ${path}`, body);
    } catch (e) { console.error(path, e); return fail('busy', 500); }
  }
  private member(id: string, what: string, b: Record<string, unknown>): Response {
    const a = this.accounts, me = (ok: boolean) => (ok ? json(a.profile(id)) : fail('bad', 400)), said = (r: object | 'bad' | 'coins') => (r === 'bad' ? fail(r, 400) : r === 'coins' ? fail(r, 409) : json(r));
    switch (what) {
      case 'GET me': return json(a.profile(id));
      case 'GET ranking': return json(a.ranking(id));
      case 'POST draw': return b.odds === ODDS_SHOWN ? said(a.draw(id, b.n, b.key, b.pay)) : fail('old', 409);
      case 'POST squad': return me(a.squad(id, b.squad));
      case 'POST name': return me(a.rename(id, b.name));
      case 'POST cpu': a.cpuMatch(id); return json(a.profile(id));
      case 'POST refill': a.refill(id); return json(a.profile(id));
      case 'POST train': return said(a.train(id, b.card, b.level, b.pay));
      case 'POST buy': return said(a.buy(id, b.card, b.pay));
      case 'POST piggy': return said(a.piggy(id));
      case 'POST road': return json(a.road(id));
      case 'POST age': return me(a.setAge(id, b.band));
      case 'POST delete': a.remove(id); return json({ ok: true });
      default: return fail('bad', 404);
    }
  }
  private async googleKeys(): Promise<Record<string, string>> {
    if (this.keys && Date.now() - this.keys.at < 3_600_000) return this.keys.all;
    const res = await fetch(KEYS_URL); if (!res.ok) throw new Error(`keys ${res.status}`);
    const v = (await res.json()) as { keys: { keyId: number; base64: string }[] }; this.keys = { at: Date.now(), all: Object.fromEntries(v.keys.map((k) => [String(k.keyId), k.base64])) };
    return this.keys.all;
  }
  private async refunds(req: Request): Promise<Response> {
    if (!this.env.REVENUECAT_HOOK || req.headers.get('authorization') !== this.env.REVENUECAT_HOOK) return fail('auth', 401);
    const text = await req.text(); if (text.length > 100_000) return fail('bad', 400);
    try { webhook(this.accounts, JSON.parse(text)); } catch { return fail('bad', 400); }
    return json({ ok: true });
  }
  private async body(req: Request): Promise<Record<string, unknown> | null> {
    const text = await req.text(); if (text.length > 2000) return null;
    try { const v: unknown = JSON.parse(text || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
  }
  /** New accounts for one address in an hour. */
  private mayJoin(ip: string): boolean {
    const t = Date.now(); if (this.joins.size > 5000) this.joins = new Map([...this.joins].filter(([, v]) => v.until > t));
    const j = this.joins.get(ip); if (!j || j.until < t) { this.joins.set(ip, { n: 1, until: t + JOIN_WINDOW }); return true; }
    return ++j.n <= JOINS;
  }

  // ---- looking for a match
  private queue(req: Request): Response {
    if (req.headers.get('upgrade') !== 'websocket') return fail('bad', 426);
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]; ws.accept();
    const late = setTimeout(() => ws.close(1008, 'hello'), HELLO); let greeted = false;
    ws.addEventListener('message', (e) => { if (greeted) return; greeted = true; clearTimeout(late); void this.greet(ws, e.data).catch((x) => { console.error('queue', x); this.tell(ws, { k: 'fail', why: 'busy' }); }); });
    ws.addEventListener('close', () => { clearTimeout(late); this.forget(ws); }); ws.addEventListener('error', () => this.forget(ws));
    return new Response(null, { status: 101, webSocket: client });
  }
  private tell(ws: WebSocket, m: QueueMsg): void { try { ws.send(JSON.stringify(m)); if (m.k !== 'waiting') ws.close(1000, 'done'); } catch { /* already gone */ } }
  private forget(ws: WebSocket): void { for (const w of this.waiting) if (w.ws === ws) clearTimeout(w.stop); this.waiting = this.waiting.filter((w) => w.ws !== ws); }

  private async greet(ws: WebSocket, data: unknown): Promise<void> {
    let h: Partial<QueueHello> = {}; try { h = JSON.parse(String(data).slice(0, 500)) as Partial<QueueHello>; } catch { /* handled as a failed login */ }
    if (h.protocol !== PROTOCOL) return this.tell(ws, { k: 'fail', why: 'old' });
    const id = await this.accounts.auth(h.token), me = id && this.accounts.info(id); if (!id || !me) return this.tell(ws, { k: 'fail', why: 'auth' });
    if (ws.readyState !== WebSocket.READY_STATE_OPEN) return;
    for (const w of this.waiting.filter((x) => x.id === id)) { this.forget(w.ws); w.ws.close(1000, 'again'); }
    if (h.mode === 'friend') return this.friend(ws, id, me, typeof h.code === 'string' ? h.code : '');
    const rookie = this.accounts.rookie(id), venue = rookie ? VENUES[0] : venueOf(h.venue); if (!venue) return this.tell(ws, { k: 'fail', why: 'bad' }); if (!rookie && (this.accounts.profile(id)?.coins ?? 0) < venue.stake) return this.tell(ws, { k: 'fail', why: 'coins' });
    const rival = this.waiting.filter((w) => w.venue === venue).sort((a, b) => Math.abs(a.me.rating - me.rating) - Math.abs(b.me.rating - me.rating))[0];
    if (rival) { this.forget(rival.ws); return this.pair([rival, { ws, me }], null, venue); }
    this.waiting.push({ id, ws, me, code: null, venue, stop: setTimeout(() => { this.forget(ws); void this.pair([{ ws, me }, { ws: null, me: this.stranger(id, me.rating, venue) }], 1, venue); }, LOOK) });
    this.tell(ws, { k: 'waiting' });
  }
  /** A team for the CPU to play with: somebody's from the table, or one of the house. The dearer the place, the better it has to be. */
  private stranger(id: string, rating: number, venue: Venue): PlayerInfo { const near = Math.max(rating, venue.level), p = this.accounts.neighbour(id, near); return p && p.rating >= venue.level ? p : houseTeam(near, random); }
  private async friend(ws: WebSocket, id: string, me: PlayerInfo, code: string): Promise<void> {
    if (code) { const host = this.waiting.find((w) => w.code === code); if (!host) return this.tell(ws, { k: 'fail', why: 'code' }); this.forget(host.ws); return this.pair([host, { ws, me }], null, null); }
    let fresh = ''; do fresh = String(Math.floor(random() * 10000)).padStart(4, '0'); while (this.waiting.some((w) => w.code === fresh));
    this.waiting.push({ id, ws, me, code: fresh, venue: null, stop: setTimeout(() => { this.forget(ws); this.tell(ws, { k: 'fail', why: 'code' }); }, FRIEND) });
    this.tell(ws, { k: 'waiting', code: fresh });
  }
  /** `venue` null = between friends, for nothing. */
  private async pair(two: readonly [{ ws: WebSocket | null; me: PlayerInfo }, { ws: WebSocket | null; me: PlayerInfo }], cpu: Seat | null, venue: Venue | null): Promise<void> {
    const room = this.env.ROOM.newUniqueId(), tickets = [hex(16), hex(16)] as const, stake = venue?.stake ?? 0, first = matchId(room.toString(), 0);
    const poor = this.accounts.stake(first, two.flatMap((p) => (p.ws ? [p.me.id] : [])), stake); // coins may have been spent on another device while waiting
    if (poor.length) { for (const p of two) if (p.ws) this.tell(p.ws, { k: 'fail', why: poor.includes(p.me.id) ? 'coins' : 'busy' }); return; }
    try {
      await this.env.ROOM.get(room).open({ players: [two[0].me, two[1].me], tickets, cpu, friendly: !venue, stake });
      two.forEach((p, i) => p.ws && this.tell(p.ws, { k: 'room', id: room.toString(), ticket: tickets[i]! }));
    } catch (e) { console.error('room', e); this.accounts.refund(first); for (const p of two) if (p.ws) this.tell(p.ws, { k: 'fail', why: 'busy' }); }
  }

  /** Called by a room when a match is over. */
  settle(match: string, players: readonly [PlayerInfo, PlayerInfo], report: MatchReport, o: { cpu: Seat | null; friendly: boolean; stake: number }): [Reward | null, Reward | null] { return this.accounts.settle(match, players, report, o); }
  /** Called by a room when both want another match: their stakes, and their teams as they are now. */
  renew(match: string, players: readonly [PlayerInfo, PlayerInfo], o: { cpu: Seat | null; stake: number }): [PlayerInfo, PlayerInfo] | 'coins' {
    if (this.accounts.stake(match, players.filter((_, i) => i !== o.cpu).map((p) => p.id), o.stake).length) return 'coins';
    return players.map((p, i) => (i === o.cpu ? p : this.accounts.info(p.id) ?? p)) as [PlayerInfo, PlayerInfo];
  }
}
