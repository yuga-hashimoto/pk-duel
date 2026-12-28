import { catalogRejection,renewCatalogRoom,settleCatalogRoom } from './catalog';
import { DurableObject } from 'cloudflare:workers';
import type { ApiError, QueueHello, QueueMsg } from '../src/core/account';
import { PROTOCOL, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import type { MatchReport } from '../src/core/duel/room';
import { Accounts, hex, random } from './accounts';
import { STARTERS, STARTER_CARDS } from '../src/core/cards';
import { withoutMine } from '../src/core/cpu';
import { Rng } from '../src/core/rng';
import { dayOf, entryCost, weekOf, ODDS_SHOWN, VENUES, venueOf, type Venue } from '../src/core/economy';
import { CALL_OFF } from '../src/core/arrival';
import { closest, distance } from '../src/core/duel/matchmaking';
import { rankedBotPool,botTeam } from './bots';
import { adCallback, KEYS_URL } from './admob';
import { syncPurchases, webhook } from './revenuecat';
import { jpegSize, PHOTO } from '../src/core/social';
import { authConfig, deleteAccount, login, type AuthDeps } from './auth';
import { fromBase64, keySource, Nonces, toBase64 } from './identity';
import { network } from './network';
import { judgePhoto } from './moderation';
import { matchId } from './room';
import type { Env } from './index';

interface Waiting { target?: string; /** came with this code while the host was away */ invite?: string; since: number; rookie: boolean; maxStake: number; id: string; ws: WebSocket; me: PlayerInfo; code: string | null; venue: Venue | null; stop: ReturnType<typeof setTimeout> }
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
  private invited = new Map<string,number>();
  /** Matches whose stakes are booked while their room has not answered yet. */
  private opening = new Set<string>();
  private joins = new Map<string, { n: number; until: number }>();
  private readonly nonces = new Nonces();
  private readonly keys = keySource();
  private ssvKeys: { at: number; all: Record<string, string> } | null = null;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.accounts = new Accounts(ctx.storage.sql); }

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.slice(5);
    try {
      if (path === 'queue') return this.queue(req);
      const outdated=catalogRejection(req,path);if(outdated)return outdated;
      if (path === 'admob' && req.method === 'GET') return (await adCallback(this.accounts, new URL(req.url).search.slice(1), await this.googleKeys(), this.env.ADMOB_UNITS ?? '')) ? json({ ok: true }) : fail('bad', 400);
      if (path === 'revenuecat' && req.method === 'POST') return this.refunds(req);
      if (req.method === 'GET' && path === 'config') return json(authConfig(this.env));
      if (req.method === 'GET' && path === 'nonce') return json({ nonce: this.nonces.issue() });
      if (req.method === 'GET' && path.startsWith('photo/')) return this.photo(path.slice(6));
      const body = req.method === 'POST' ? await this.body(req, LIMITS[path] ?? 2000) : {}; if (!body) return fail('bad', 400);
      if (path.startsWith('admin/')) return this.admin(req, `${req.method} ${path.slice(6)}`, body);
      if (path === 'join' && req.method === 'POST') return this.mayJoin(req.headers.get('cf-connecting-ip') ?? '') ? json(await this.accounts.join(body.name, body.via)) : fail('busy', 429);
      const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', id = await this.accounts.auth(token);
      if (path === 'login' && req.method === 'POST') { if (!id && !this.mayJoin(req.headers.get('cf-connecting-ip') ?? '')) return fail('busy', 429); return login(this.deps, id, body, `${new URL(req.url).origin}/`); }
      // `gone`: the account was deleted or the key signed out, so the device may start anew; anything else must not throw a key away.
      if (!id) return fail((await this.accounts.gone(token)) ? 'gone' : 'auth', 401);
      await this.release(id);
      // Waits for RevenueCat; booking what it says is safe to run twice.
      if (path === 'sync' && req.method === 'POST') return json(await syncPurchases(this.accounts, id, this.env.REVENUECAT_KEY, this.env.TEST_STORE === '1'));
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
    if (what === 'GET metrics') return json(this.accounts.metrics.rows(dayOf(Date.now()), new URL(req.url).searchParams.get('days')));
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
      case 'POST block': return me(a.friendAction(id, b.target, 'block'));
      case 'POST logout': await a.signOut(token); return json({ ok: true });
      case 'POST delete': { if (b.sure !== true) return fail('bad', 400); for (const w of this.waiting.filter((x) => x.id === id)) { this.forget(w.ws); w.ws.close(1000, 'gone'); } return deleteAccount(this.deps, id); }
      case 'GET friends': { const list = a.friends(id); for(const r of list.rows) { const invite=this.waiting.find(w=>w.id===r.id && w.target===id && w.code && a.approved(id,r.id)); if(invite?.code) r.invite=invite.code; } return json(list); }
      case 'POST friends': return a.friendAction(id,b.id,b.action) ? json(a.friends(id)) : fail('bad',400);
      case 'POST declineInvite': {
        const invite=this.waiting.find(w=>w.id===b.id && w.target===id);
        if(!invite) return fail('code',404);
        this.forget(invite.ws); this.tell(invite.ws,{k:'fail',why:'code'}); return json(a.friends(id));
      }
      case 'POST presence': return a.visibility(id,b.visible) ? json(a.friends(id)) : fail('bad',400);
      case 'GET weekly': return json(a.weekly(id));
      case 'GET receipts': return json(a.receipts(id));
      case 'GET ranking': return json(a.ranking(id));
      case 'POST draw': return b.odds === ODDS_SHOWN ? said(a.draw(id, b.n, b.key, b.pay)) : fail('old', 409);
      case 'POST squad': return me(a.squad(id, b.squad));
      case 'POST name': return me(a.rename(id, b.name));
      case 'POST cpu': a.cpuMatch(id); return json(a.profile(id));
      case 'POST refill': a.refill(id); return json(a.profile(id));
      case 'POST train': return said(a.train(id, b.card, b.level, b.pay));
      case 'POST buy': return said(a.buy(id, b.card, b.pay));
      case 'POST piggy': return b.odds === ODDS_SHOWN ? said(a.piggy(id)) : fail('old', 409);
      case 'POST road': return b.odds === ODDS_SHOWN ? json(a.road(id)) : fail('old', 409);
      case 'POST age': return me(a.setAge(id, b.band));
      default: return fail('bad', 404);
    }
  }
  private async googleKeys(): Promise<Record<string, string>> {
    if (this.ssvKeys && Date.now() - this.ssvKeys.at < 3_600_000) return this.ssvKeys.all;
    const res = await fetch(KEYS_URL); if (!res.ok) throw new Error(`keys ${res.status}`);
    const v = (await res.json()) as { keys: { keyId: number; base64: string }[] }; this.ssvKeys = { at: Date.now(), all: Object.fromEntries(v.keys.map((k) => [String(k.keyId), k.base64])) };
    return this.ssvKeys.all;
  }
  private async refunds(req: Request): Promise<Response> {
    if (!this.env.REVENUECAT_HOOK || req.headers.get('authorization') !== this.env.REVENUECAT_HOOK) return fail('auth', 401);
    const text = await req.text(); if (text.length > 100_000) return fail('bad', 400);
    try { webhook(this.accounts, JSON.parse(text)); } catch { return fail('bad', 400); }
    return json({ ok: true });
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

  private release(id: string): Promise<void> {
    return this.accounts.release(id, async (game) => this.opening.has(game) || this.env.ROOM.get(this.env.ROOM.idFromString(game.split('#')[0]!)).live());
  }

  // ---- looking for a match
  private queue(req: Request): Response {
    if (req.headers.get('upgrade') !== 'websocket') return fail('bad', 426);
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]; ws.accept();
    const late = setTimeout(() => ws.close(1008, 'hello'), HELLO); let greeted = false;
    ws.addEventListener('message', (e) => { if (greeted) { if (e.data === CALL_OFF) this.callOff(ws); return; } greeted = true; clearTimeout(late); void this.greet(ws, e.data).catch((x) => { console.error('queue', x); this.tell(ws, { k: 'fail', why: 'busy' }); }); });
    ws.addEventListener('close', () => { clearTimeout(late); this.forget(ws); }); ws.addEventListener('error', () => this.forget(ws));
    return new Response(null, { status: 101, webSocket: client });
  }
  private tell(ws: WebSocket, m: QueueMsg): void { try { ws.send(JSON.stringify(m)); if (m.k !== 'waiting') ws.close(1000, 'done'); } catch { /* already gone */ } }
  private forget(ws: WebSocket): void { for (const w of this.waiting) if (w.ws === ws) clearTimeout(w.stop); this.waiting = this.waiting.filter((w) => w.ws !== ws); }

  private async greet(ws: WebSocket, data: unknown): Promise<void> {
    let h: Partial<QueueHello> = {}; try { h = JSON.parse(String(data).slice(0, 500)) as Partial<QueueHello>; } catch { /* handled as a failed login */ }
    if (h.protocol !== PROTOCOL) return this.tell(ws, { k: 'fail', why: 'old' });
    const id = await this.accounts.auth(h.token), me = id && this.accounts.info(id); if (!id || !me) return this.tell(ws, { k: 'fail', why: 'auth' });
    await this.release(id);
    if (ws.readyState !== WebSocket.READY_STATE_OPEN) return;
    if (this.accounts.active(id)) return this.tell(ws,{k:'fail',why:'busy'});
    for (const w of this.waiting.filter((x) => x.id === id)) { this.forget(w.ws); w.ws.close(1000, 'again'); }
    if (h.mode === 'weekly') {
      const weekly = weekOf(Date.now()), loan = {...me,squad:STARTERS,levels:STARTER_CARDS,rating:1000};
      // the same team for everybody all week, and nobody of the team on loan
      const rng = new Rng(weekly), cpu = {...botTeam(1000,()=>0),...withoutMine({squad:STARTERS,levels:STARTER_CARDS},STARTERS,()=>rng.next()),rating:1100+(weekly%4)*100};
      return this.pair([{ws,me:loan,maxStake:0},{ws:null,me:cpu,maxStake:0}],1,null,weekly);
    }
    if (h.mode === 'friend') return this.friend(ws, id, me, typeof h.code === 'string' ? h.code : '', typeof h.target === 'string' ? h.target : undefined);
    if(h.mode!=='ranked') return this.tell(ws,{k:'fail',why:'bad'});
    const rookie = this.accounts.rookie(id), venue = rookie ? VENUES[0] : venueOf(h.venue); if (!venue) return this.tell(ws, { k: 'fail', why: 'bad' }); if (!rookie && (this.accounts.profile(id)?.coins ?? 0) < venue.stake) return this.tell(ws, { k: 'fail', why: 'coins' });
    const maxStake = typeof h.maxStake === 'number' && Number.isInteger(h.maxStake) && h.maxStake >= 0 ? h.maxStake : 0;
    if (entryCost(venue.stake,Number(rookie)) > maxStake) return this.tell(ws, { k: 'fail', why: 'coins' });
    const candidate = { id, ws, me, code: null, venue, rookie, maxStake, since: Date.now() };
    const find = () => closest(candidate, this.waiting.filter(w => w.ws !== ws && w.venue === venue && w.ws.readyState === WebSocket.READY_STATE_OPEN && !this.accounts.blocked(id, w.id)), Date.now());
    const rival = find();
    if (rival) { this.forget(rival.ws); return this.pair([rival, candidate], null, venue); }
    this.waiting.push({ ...candidate, stop: setTimeout(() => {
      this.forget(ws); if (ws.readyState !== WebSocket.READY_STATE_OPEN) return;
      const rival = find();
      if (rival) { this.forget(rival.ws); void this.pair([rival, candidate], null, venue); }
      else {const cpu=this.stranger(candidate,venue);if(!cpu)this.tell(ws,{k:'fail',why:'busy'});else void this.pair([candidate,{ws:null,me:cpu,maxStake:0}],1,venue);}
    }, LOOK) });
    this.tell(ws, { k: 'waiting' });
  }
  /** Match against a dedicated CPU profile with the same rating as on the
   * ladder. Never borrow an absent person's name, photo or team. */
  private stranger(a:{id:string;me:PlayerInfo;rookie:boolean;since:number},venue:Venue):PlayerInfo|null{
    const near=Math.max(a.me.rating,venue.level),team=rankedBotPool(near,venue.level,random,this.accounts.rankedBots(),
      b=>!this.accounts.blocked(a.id,b.id),b=>Number.isFinite(distance(a,{me:b,rookie:false,since:a.since},a.since+LOOK)));
    return team?{...team,...withoutMine(team,a.me.squad,random)}:null;
  }
  private async friend(ws: WebSocket, id: string, me: PlayerInfo, code: string, target?:string): Promise<void> {
    if (code) {
      const owner = this.accounts.invites.host(code), host = this.waiting.find((w) => w.code === code && w.ws.readyState === WebSocket.READY_STATE_OPEN);
      if (owner === id) return this.host(ws, id, me);
      // The host is in another app, sending this very link: wait for them.
      if (owner && !host && !this.accounts.blocked(id, owner)) {
        this.waiting.push({ id, ws, me, code: null, invite: code, venue: null, since: Date.now(), rookie: false, maxStake: 0, stop: setTimeout(() => { this.forget(ws); this.tell(ws, { k: 'fail', why: 'code' }); }, FRIEND) });
        return this.tell(ws, { k: 'waiting' });
      }
      if (!host || this.accounts.blocked(id,host.id) || (host.target && (host.target!==id || !this.accounts.approved(id,host.id)))) return this.tell(ws, { k: 'fail', why: 'code' });
      this.forget(host.ws); this.taken(code); return this.pair([host, { ws, me, maxStake: 0 }], null, null);
    }
    if (!target) return this.host(ws, id, me);
    const reciprocal=this.waiting.find(w=>w.id===target && w.target===id && w.ws.readyState===WebSocket.READY_STATE_OPEN);
    if(reciprocal && this.accounts.approved(id,target)) {this.forget(reciprocal.ws); return this.pair([reciprocal,{ws,me,maxStake:0}],null,null);}
    const key=id+':'+target, now=Date.now();
    if (!this.accounts.friends(id).rows.some(r=>r.id===target && r.state==='friend' && r.available) || (this.invited.get(key)??0)>now-30000) return this.tell(ws,{k:'fail',why:'busy'});
    this.invited.set(key,now);
    if(this.invited.size>5000) for(const [k,t] of this.invited) if(t<now-300000) this.invited.delete(k);
    const fresh = this.freshCode();
    this.waiting.push({ id, ws, me, code: fresh, venue: null, target, since: Date.now(), rookie: false, maxStake: 0, stop: setTimeout(() => { this.forget(ws); this.tell(ws, { k: 'fail', why: 'code' }); }, FRIEND) });
    this.tell(ws, { k: 'waiting', code: fresh });
  }
  private freshCode(): string { let c = ''; do c = String(Math.floor(random() * 10000)).padStart(4, '0'); while (this.waiting.some((w) => w.code === c) || this.accounts.invites.host(c)); return c; }
  /** Waits under a code for whoever has the link. Coming back finds the same code, and perhaps the friend. */
  private async host(ws: WebSocket, id: string, me: PlayerInfo): Promise<void> {
    const { code, left } = this.accounts.invites.open(id, () => this.freshCode());
    const guest = this.waiting.find((w) => w.invite === code && w.ws.readyState === WebSocket.READY_STATE_OPEN && !this.accounts.blocked(id, w.id));
    if (guest) { this.forget(guest.ws); this.taken(code); return this.pair([{ ws, me, maxStake: 0 }, guest], null, null); }
    this.waiting.push({ id, ws, me, code, venue: null, since: Date.now(), rookie: false, maxStake: 0, stop: setTimeout(() => { this.forget(ws); this.taken(code); this.tell(ws, { k: 'fail', why: 'code' }); }, left) });
    this.tell(ws, { k: 'waiting', code });
  }
  /** Nobody else can come with this code any more. */
  private taken(code: string): void { this.accounts.invites.close(code); for (const w of this.waiting.filter((x) => x.invite === code)) { this.forget(w.ws); this.tell(w.ws, { k: 'fail', why: 'code' }); } }
  private callOff(ws: WebSocket): void { const mine = this.waiting.find((w) => w.ws === ws && w.code && !w.target); if (mine) { this.forget(ws); this.taken(mine.code!); } }
  /** `venue` null = between friends, for nothing. */
  private async pair(two: readonly [{ ws: WebSocket | null; me: PlayerInfo; maxStake: number }, { ws: WebSocket | null; me: PlayerInfo; maxStake: number }], cpu: Seat | null, venue: Venue | null, weekly?: number): Promise<void> {
    if (two.some(p=>p.ws && this.accounts.active(p.me.id))) { for(const p of two) if(p.ws) this.tell(p.ws,{k:'fail',why:'busy'}); return; }
    if (two.some(p=>p.ws && p.ws.readyState!==WebSocket.READY_STATE_OPEN)) { for(const p of two) if(p.ws) this.tell(p.ws,{k:'fail',why:'busy'}); return; }
    const room = this.env.ROOM.newUniqueId(), tickets = [hex(16), hex(16)] as const, stake = venue?.stake ?? 0, first = matchId(room.toString(), 0);
    if (two.some(p => p.ws && entryCost(stake,Number(this.accounts.rookie(p.me.id))) > p.maxStake)) { for (const p of two) if (p.ws) this.tell(p.ws, { k: 'fail', why: 'coins' }); return; }
    const poor = this.accounts.stake(first, two.flatMap((p) => (p.ws ? [p.me.id] : [])), stake, cpu !== null); // coins may have been spent on another device while waiting
    if (poor.length) { for (const p of two) if (p.ws) this.tell(p.ws, { k: 'fail', why: poor.includes(p.me.id) ? 'coins' : 'busy' }); return; }
    this.opening.add(first);
    try {
      await this.env.ROOM.get(room).open({ protocol: PROTOCOL, players: [two[0].me, two[1].me], tickets, cpu, friendly: !venue, stake, ...(weekly !== undefined ? {weekly} : {}) });
      two.forEach((p, i) => p.ws && this.tell(p.ws, { k: 'room', id: room.toString(), ticket: tickets[i]! }));
    } catch (e) { console.error('room', e); this.accounts.refund(first); for (const p of two) if (p.ws) this.tell(p.ws, { k: 'fail', why: 'busy' }); }
    finally { this.opening.delete(first); }
  }

  /** Called by a room when a match is over. */
  settle(match: string, players: readonly [PlayerInfo, PlayerInfo], report: MatchReport, o: { cpu: Seat | null; friendly: boolean; stake: number; weekly?: number; protocol?:number }): [Reward | null, Reward | null] { return settleCatalogRoom(this.accounts,o.protocol,match,players,report,o); }
  /** Called by a room when both want another match: their stakes, and their teams as they are now. */
  renew(match: string, players: readonly [PlayerInfo, PlayerInfo], o: { cpu: Seat | null; stake: number; maxStake: readonly [number, number];protocol?:number }): [PlayerInfo, PlayerInfo] | 'coins' {
    return renewCatalogRoom(o.protocol,()=>{
      if (players.some((p, i) => i !== o.cpu && (this.accounts.active(p.id) || entryCost(o.stake,Number(this.accounts.rookie(p.id))) > o.maxStake[i]!))) return 'coins';
      if (this.accounts.stake(match, players.filter((_, i) => i !== o.cpu).map((p) => p.id), o.stake, o.cpu !== null).length) return 'coins';
      return players.map((p,i)=>i===o.cpu?{...p,rating:this.accounts.rankedBots().find(b=>b.id===p.id)?.rating??p.rating}:this.accounts.info(p.id)??p) as [PlayerInfo,PlayerInfo];
    });
  }
}

