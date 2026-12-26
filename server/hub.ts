import { DurableObject } from 'cloudflare:workers';
import type { ApiError, QueueHello, QueueMsg } from '../src/core/account';
import { PROTOCOL, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import type { MatchReport } from '../src/core/duel/room';
import { Accounts, hex, random } from './accounts';
import { ODDS_SHOWN, VENUES, venueOf, type Venue } from '../src/core/economy';
import { houseTeam } from './house';
import { jpegSize, PHOTO } from '../src/core/social';
import { authConfig, deleteAccount, login, type AuthDeps } from './auth';
import { fromBase64, keySource, Nonces, toBase64 } from './identity';
import { network } from './network';
import { judgePhoto } from './moderation';
import { matchId } from './room';
import type { Env } from './index';

interface Waiting { id: string; ws: WebSocket; me: PlayerInfo; code: string | null; venue: Venue | null; stop: ReturnType<typeof setTimeout> }
/** ms to look for a person, to wait for a friend, and for the first word on a new line; slow phones freeze for some seconds while they draw the first picture */
const LOOK = 6000, FRIEND = 300_000, HELLO = 12_000;
/** Phones of one network often share an address, so this only stops floods. */
const JOINS = 100, JOIN_WINDOW = 3_600_000;
/** Longest request body, for the ones that carry more than a few words. */
const LIMITS: Partial<Record<string, number>> = { login: 8000, photo: Math.ceil((PHOTO.maxBytes * 4) / 3) + 200 };
const json = (v: unknown, status = 200) => Response.json(v, { status });
const fail = (why: ApiError, status: number) => json({ error: why }, status);

/** The one place that knows everybody: accounts, table, and who is looking for a match. */
export class Hub extends DurableObject<Env> {
  private readonly accounts: Accounts;
  private waiting: Waiting[] = [];
  private joins = new Map<string, { n: number; until: number }>();
  private readonly nonces = new Nonces();
  private readonly keys = keySource();
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.accounts = new Accounts(ctx.storage.sql); }

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.slice(5);
    try {
      if (path === 'queue') return this.queue(req);
      if (req.method === 'GET' && path === 'config') return json(authConfig(this.env));
      if (req.method === 'GET' && path === 'nonce') return json({ nonce: this.nonces.issue() });
      if (req.method === 'GET' && path.startsWith('photo/')) return this.photo(path.slice(6));
      const body = req.method === 'POST' ? await this.body(req, LIMITS[path] ?? 2000) : {}; if (!body) return fail('bad', 400);
      if (path.startsWith('admin/')) return this.admin(req, `${req.method} ${path.slice(6)}`, body);
      if (path === 'join' && req.method === 'POST') return this.mayJoin(req.headers.get('cf-connecting-ip') ?? '') ? json(await this.accounts.join(body.name)) : fail('busy', 429);
      const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', id = await this.accounts.auth(token);
      if (path === 'login' && req.method === 'POST') { if (!id && !this.mayJoin(req.headers.get('cf-connecting-ip') ?? '')) return fail('busy', 429); return login(this.deps, id, body, `${new URL(req.url).origin}/`); }
      // `gone`: the account was deleted or the key signed out, so the device may start anew; anything else must not throw a key away.
      if (!id) return fail((await this.accounts.gone(token)) ? 'gone' : 'auth', 401);
      return await this.member(id, `${req.method} ${path}`, body, token);
    } catch (e) { console.error(path, e); return fail('busy', 500); }
  }
  private get deps(): AuthDeps { return { accounts: this.accounts, env: this.env, nonces: this.nonces, keys: this.keys }; }
  private photo(version: string): Response {
    const data = /^[0-9a-f]{32}$/.test(version) ? this.accounts.photo(version) : null;
    return data ? new Response(data.slice(), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' } }) : fail('bad', 404);
  }
  /** For the developer, with the secret ADMIN_KEY: what was reported, and taking down or giving back. */
  private admin(req: Request, what: string, b: Record<string, unknown>): Response {
    const key = this.env.ADMIN_KEY; if (!key || key.length < 16 || req.headers.get('x-admin-key') !== key) return fail('auth', 401);
    if (what === 'GET reports') return json(this.accounts.reports());
    if (what !== 'POST takedown' && what !== 'POST restore') return fail('bad', 404);
    if (typeof b.id !== 'string' || !this.accounts.exists(b.id)) return fail('bad', 400);
    if (what === 'POST takedown') this.accounts.takedown(b.id, b.remove === true); else this.accounts.restore(b.id);
    return json({ ok: true });
  }
  private async upload(id: string, data: unknown): Promise<Response> {
    let bytes: Uint8Array; try { bytes = fromBase64(String(data)); } catch { return fail('bad', 400); }
    if (bytes.length > PHOTO.maxBytes || !jpegSize(bytes)) return fail('bad', 400);
    if (!this.accounts.tryPhoto(id)) return fail('limit', 429);
    const judged = this.env.MODERATION === 'off' ? 'ok' : await judgePhoto(this.env.AI, toBase64(bytes)); // what is judged is exactly what is kept
    if (judged !== 'ok') return judged === 'no' ? fail('photo', 400) : fail('busy', 503);
    return this.accounts.setPhoto(id, bytes) ? json(this.accounts.profile(id)) : fail('bad', 400);
  }
  private async member(id: string, what: string, b: Record<string, unknown>, token: string): Promise<Response> {
    const a = this.accounts, me = (ok: boolean) => (ok ? json(a.profile(id)) : fail('bad', 400)), said = (r: object | 'bad' | 'coins') => (r === 'bad' ? fail(r, 400) : r === 'coins' ? fail(r, 409) : json(r));
    switch (what) {
      case 'GET me': return json(a.profile(id));
      case 'POST avatar': return me(a.setAvatar(id, b.avatar));
      case 'POST photo': return this.upload(id, b.data);
      case 'POST report': return me(a.report(id, b.target));
      case 'POST block': return me(a.block(id, b.target));
      case 'POST unblock': a.unblock(id); return json(a.profile(id));
      case 'POST logout': await a.signOut(token); return json({ ok: true });
      case 'POST delete': { if (b.sure !== true) return fail('bad', 400); for (const w of this.waiting.filter((x) => x.id === id)) { this.forget(w.ws); w.ws.close(1000, 'gone'); } return deleteAccount(this.deps, id); }
      case 'GET ranking': return json(a.ranking(id));
      case 'POST draw': return b.odds === ODDS_SHOWN ? said(a.draw(id, b.n, b.key)) : fail('old', 409);
      case 'POST squad': return me(a.squad(id, b.squad));
      case 'POST name': return me(a.rename(id, b.name));
      case 'POST cpu': a.cpuMatch(id); return json(a.profile(id));
      case 'POST refill': a.refill(id); return json(a.profile(id));
      case 'POST train': return said(a.train(id, b.card, b.level));
      case 'POST buy': return said(a.buy(id, b.card));
      case 'POST piggy': return said(a.piggy(id));
      case 'POST road': return json(a.road(id));
      default: return fail('bad', 404);
    }
  }
  private async body(req: Request, limit: number): Promise<Record<string, unknown> | null> {
    const text = await req.text(); if (text.length > limit) return null;
    try { const v: unknown = JSON.parse(text || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
  }
  /** New accounts for one address in an hour. */
  private mayJoin(address: string): boolean {
    const ip = network(address);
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
    const rival = this.waiting.filter((w) => w.venue === venue && !this.accounts.social.blocks(id, w.id)).sort((a, b) => Math.abs(a.me.rating - me.rating) - Math.abs(b.me.rating - me.rating))[0];
    if (rival) { this.forget(rival.ws); return this.pair([rival, { ws, me }], null, venue); }
    this.waiting.push({ id, ws, me, code: null, venue, stop: setTimeout(() => { this.forget(ws); void this.pair([{ ws, me }, { ws: null, me: this.stranger(id, me.rating, venue) }], 1, venue); }, LOOK) });
    this.tell(ws, { k: 'waiting' });
  }
  /** A team for the CPU to play with: somebody's from the table, or one of the house. The dearer the place, the better it has to be. */
  private stranger(id: string, rating: number, venue: Venue): PlayerInfo { const near = Math.max(rating, venue.level), p = this.accounts.neighbour(id, near); return p && p.rating >= venue.level ? p : houseTeam(near, random); }
  private async friend(ws: WebSocket, id: string, me: PlayerInfo, code: string): Promise<void> {
    if (code) { const host = this.waiting.find((w) => w.code === code); if (!host || this.accounts.social.blocks(id, host.id)) return this.tell(ws, { k: 'fail', why: 'code' }); this.forget(host.ws); return this.pair([host, { ws, me }], null, null); }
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
