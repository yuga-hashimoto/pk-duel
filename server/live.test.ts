import { CATALOG_HEADER, CATALOG_REVISION } from '../src/core/catalog';
import { WOMEN_KEEPERS, WOMEN_TAKERS } from '../src/core/cards/women';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DrawReply, Profile, QueueMsg, Ranking } from '../src/core/account';
import { DuelClient } from '../src/core/duel/client';
import { KeeperPerson, TakerPerson } from '../src/core/duel/people';
import { PROTOCOL, type ServerMsg } from '../src/core/duel/protocol';
import { dayOf, ODDS_SHOWN, shelfOf } from '../src/core/economy';
import { initPhysics, PkWorld } from '../src/core/world';

/** Real sockets and real time against a running server: LIVE=http://localhost:8799 npx vitest run server/live */
const URL_ = process.env.LIVE ?? '', ws = (path: string) => new WebSocket(URL_.replace(/^http/, 'ws') + path);
const call = async <T>(token: string, path: string, body?: object) => (await fetch(`${URL_}/api/${path}`, { headers: { authorization: `Bearer ${token}`, [CATALOG_HEADER]: CATALOG_REVISION }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })).json() as Promise<T>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const join = async (name: string) => (await (await fetch(`${URL_}/api/join`, { method: 'POST', headers:{[CATALOG_HEADER]:CATALOG_REVISION},body: JSON.stringify({ name }) })).json() as { token: string }).token;

class Phone {
  client!: DuelClient; private sock!: WebSocket; readonly mismatches: string[] = []; judged = 0; private mind: TakerPerson | KeeperPerson | null = null; private n = -1; private timer: ReturnType<typeof setInterval> | null = null; code: string | null = null; room: { id: string; ticket: string } | null = null;
  /** `idle`: kicks and saves nothing, so a match is over after three kicks each and never goes on into sudden death */
  constructor(readonly token: string, private readonly idle = false, private readonly world = new PkWorld()) {}
  seek(mode: 'ranked' | 'friend', code?: string) {
    return new Promise<void>((ok, no) => { const q = ws('/api/queue'); q.onopen = () => q.send(JSON.stringify({ token: this.token, mode, code, venue: 'street', protocol: PROTOCOL })); q.onmessage = (e) => { const m = JSON.parse(String(e.data)) as QueueMsg; if (m.k === 'waiting') this.code = m.code ?? null; else if (m.k === 'room') { this.room = m; ok(); } else no(new Error(m.why)); }; });
  }
  enter() {
    const { id, ticket } = this.room!, s = (this.sock = ws(`/api/room/${id}`)); this.client = new DuelClient(this.world, (m) => s.readyState === 1 && s.send(JSON.stringify(m)), () => performance.now());
    s.onopen = () => { s.send(JSON.stringify({ ticket, protocol:PROTOCOL })); for (let i = 0; i < 6; i++) setTimeout(() => this.client.ping(), i * 150); }; s.onmessage = (e) => this.client.receive(JSON.parse(String(e.data)) as ServerMsg);
    this.timer ??= setInterval(() => this.frame(), 16);
  }
  cut() { this.sock.close(); }
  leave() { this.sock.send('{"k":"leave"}'); }
  stop() { clearInterval(this.timer!); this.sock.close(); }
  private frame() {
    const c = this.client; c.advance(0.016); if (!c.spec || !c.sim) return;
    if (c.verdict && c.sim.result && this.n !== -2 - c.spec.n) { this.n = -2 - c.spec.n; this.judged++; if (c.verdict.outcome !== c.sim.result.outcome) this.mismatches.push(`${c.spec.n}: ${c.verdict.outcome} / ${c.sim.result.outcome}`); }
    if (c.verdict) return; if (!c.go) { if (c.canStart()) c.start(); return; }
    if (this.idle) return; if (this.n !== c.spec.n) { this.n = c.spec.n; this.mind = c.shooting ? new TakerPerson('watch', Math.random() * 1e6, 0) : new KeeperPerson('late', Math.random() * 1e6, 0); }
    if (c.sim.t < 0.12) { const m = this.mind!.act(c.sim, c.elapsed); if (m) c.act(m); }
  }
}

describe.runIf(URL_)('a running server', () => {
  beforeAll(() => initPhysics());
  it('rejects outdated catalog requests before any game mutation, preserves account controls and gates socket stakes',async()=>{
    const token=await join('catalog-test');
    const before=await call<Profile>(token,'me'),receipts=await call(token,'receipts');
    const oldRequest=(path:string,body?:object,revision?:string)=>{
      const headers={authorization:`Bearer ${token}`,...(revision===undefined?{}:{[CATALOG_HEADER]:revision}),'content-type':'application/json'};
      return fetch(`${URL_}/api/${path}`,{headers,...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
    };
    const shelf=shelfOf(dayOf(before.now))[0]!;
    const attempts:[string,object?][]=[['me'],['ranking'],['join',{name:'should-not-exist'}],['login',{}],['refill',{}],['draw',{n:10,key:'old-catalog-0001',odds:ODDS_SHOWN}],['train',{card:'sato',level:1}],['buy',{card:shelf.card.id}],['squad',{squad:before.squad}],['piggy',{odds:ODDS_SHOWN}],['road',{odds:ODDS_SHOWN}],['sync',{}]];
    for(const [path,body] of attempts)for(const revision of [undefined,'1']){
      const r=await oldRequest(path,body,revision);
      expect(r.status,path).toBe(409);expect(await r.json()).toEqual({error:'old'});
    }
    const oldSocket=await new Promise<QueueMsg>((resolve,reject)=>{
      const q=ws('/api/queue');
      const timeout=setTimeout(()=>{q.close();reject(Error('old socket timed out'));},5000);
      q.onopen=()=>q.send(JSON.stringify({token,mode:'ranked',venue:'street',protocol:PROTOCOL-1,maxStake:50}));
      q.onmessage=e=>{clearTimeout(timeout);q.close();resolve(JSON.parse(String(e.data)) as QueueMsg);};
      q.onerror=()=>{clearTimeout(timeout);reject(Error('old socket failed unexpectedly'));};
    });
    expect(oldSocket).toEqual({k:'fail',why:'old'});
    const after=await call<Profile>(token,'me');
    for(const key of ['coins','gems','pity','tickets','owned','squad','bought','rookie'] as const)expect(after[key],key).toEqual(before[key]);
    expect(await call(token,'receipts')).toEqual(receipts);
    const newIds=new Set([...WOMEN_TAKERS,...WOMEN_KEEPERS].map(c=>c.id));
    const ranking=await call<Ranking>(token,'ranking');
    expect([...ranking.rows,...(ranking.unrankedAi??[])].some(row=>newIds.has(row.ace)||newIds.has(row.keeper))).toBe(true);
    const cors=await fetch(`${URL_}/api/me`,{method:'OPTIONS',headers:{origin:'https://app.example','access-control-request-method':'GET','access-control-request-headers':CATALOG_HEADER}});
    expect(cors.headers.get('access-control-allow-headers')).toContain(CATALOG_HEADER);
    expect((await oldRequest('config')).ok).toBe(true);expect((await oldRequest('nonce')).ok).toBe(true);
    expect((await oldRequest('photo/not-a-photo')).status).toBe(404);
    expect((await oldRequest('admin/reports')).status).toBe(401);
    expect(await (await oldRequest('logout',{})).json()).toEqual({ok:true});
    // A separate authenticated guest may still delete via the old endpoint.
    const remove=await join('catalog-remove');
    const deleted=await fetch(`${URL_}/api/delete`,{method:'POST',headers:{authorization:`Bearer ${remove}`},body:JSON.stringify({sure:true})});
    expect(deleted.ok).toBe(true);expect(await deleted.json()).toEqual({ok:true});expect(await call(remove,'me')).toEqual({error:'gone'});
  },25_000);
  it('requires a current protocol ticket handshake without spending another stake',async()=>{
    const token=await join('room-catalog'),a=new Phone(token);
    await a.seek('ranked');
    const before=await call<Profile>(token,'me'),receipts=await call(token,'receipts');
    const {id,ticket}=a.room!;
    const rejected=await new Promise<{code:number;reason:string}>((resolve,reject)=>{
      const q=ws(`/api/room/${id}`),timeout=setTimeout(()=>{q.close();reject(Error('legacy room ticket was not rejected'));},5000);
      q.onopen=()=>q.send(JSON.stringify({ticket}));
      q.onmessage=()=>{clearTimeout(timeout);q.close();reject(Error('legacy ticket received match data'));};
      q.onclose=e=>{clearTimeout(timeout);resolve({code:e.code,reason:e.reason});};
    });
    expect(rejected).toEqual({code:1008,reason:'old'});
    expect((await call<Profile>(token,'me')).coins).toBe(before.coins);expect(await call(token,'receipts')).toEqual(receipts);
    a.enter();try{
      await expect.poll(()=>a.client.match?.stake,{timeout:8000}).toBe(50);
      a.leave();await expect.poll(()=>a.client.end?.reason,{timeout:5000}).toBe('left');
    }finally{a.stop();}
  },25_000);
  it('pairs two people, survives a cut line, and books the result', async () => {
    const [a, b] = [new Phone(await join('live-a')), new Phone(await join('live-b'))]; await Promise.all([a.seek('ranked'), b.seek('ranked')]); a.enter(); b.enter();
    await expect.poll(() => a.judged, { timeout: 40_000, interval: 200 }).toBeGreaterThanOrEqual(2);
    b.cut(); await sleep(1500); expect(a.client.awayUntil).not.toBeNull(); b.enter(); await expect.poll(() => a.client.awayUntil, { timeout: 4000 }).toBeNull();
    await expect.poll(() => b.judged, { timeout: 30_000, interval: 200 }).toBeGreaterThanOrEqual(3); expect(a.mismatches).toEqual([]); expect(b.mismatches).toEqual([]);
    b.leave(); await expect.poll(() => a.client.end?.reason, { timeout: 5000 }).toBe('left'); expect(a.client.end!.reward!.delta).toBeGreaterThan(0);
    const [p, q] = await Promise.all([call<Profile>(a.token, 'me'), call<Profile>(b.token, 'me')]); expect(p.wins).toBe(1); expect(q.losses).toBe(1); expect((await call<Ranking>(a.token, 'ranking')).rows.some((r) => r.me && r.name === 'live-a')).toBe(true); a.stop(); b.stop();
  }, 120_000);
  it('brings friends together by code, without points', async () => {
    const [a, b] = [new Phone(await join('friend-a')), new Phone(await join('friend-b'))], wait = a.seek('friend'); await expect.poll(() => a.code).toMatch(/^\d{4}$/); await expect(b.seek('friend', a.code === '0000' ? '1111' : '0000')).rejects.toThrow('code');
    await Promise.all([b.seek('friend', a.code!), wait]); a.enter(); b.enter(); await expect.poll(() => a.client.match?.friendly).toBe(true); a.leave(); await expect.poll(() => b.client.end, { timeout: 5000 }).toMatchObject({ reward: null }); expect(b.client.end!.winner).toBe(b.client.match!.seat); a.stop(); b.stop();
  }, 60_000);
  it('plays a friendly match through a cut line (leaves the public table alone)', async () => {
    const [a, b] = [new Phone(await join('play-a')), new Phone(await join('play-b'))], wait = a.seek('friend'); await expect.poll(() => a.code).toMatch(/^\d{4}$/); await Promise.all([b.seek('friend', a.code!), wait]); a.enter(); b.enter();
    await expect.poll(() => Math.min(a.judged, b.judged), { timeout: 40_000, interval: 200 }).toBeGreaterThanOrEqual(2); b.cut(); await sleep(1500); expect(a.client.awayUntil).not.toBeNull(); b.enter(); await expect.poll(() => a.client.awayUntil, { timeout: 4000 }).toBeNull();
    await expect.poll(() => Math.min(a.judged, b.judged), { timeout: 40_000, interval: 200 }).toBeGreaterThanOrEqual(4); expect(a.mismatches).toEqual([]); expect(b.mismatches).toEqual([]); a.leave(); await expect.poll(() => b.client.end, { timeout: 5000 }).toMatchObject({ reward: null }); a.stop(); b.stop();
  }, 100_000);
  it('offers a CPU-driven team when nobody is there', async () => {
    await sleep(3000); const a = new Phone(await join('alone')), t = Date.now(); await a.seek('ranked'); expect(Date.now() - t).toBeGreaterThan(5000); a.enter(); await expect.poll(() => a.client.match?.cpu).toBe(1);
    await expect.poll(() => a.judged, { timeout: 45_000, interval: 200 }).toBeGreaterThanOrEqual(3); expect(a.mismatches).toEqual([]); a.stop();
  }, 90_000);
  it('plays another match against the same team at the same table; a rookie puts nothing in, wins the stake and can leave for free', async () => {
    await sleep(1500); const a = new Phone(await join('again'), true); await a.seek('ranked'); expect((await call<Profile>(a.token, 'me'))).toMatchObject({ coins: 600, rookie: 10 }); a.enter(); await expect.poll(() => a.client.match?.stake, { timeout: 5000 }).toBe(50);
    await expect.poll(() => a.client.end?.reason, { timeout: 150_000, interval: 200 }).toBe('score'); const r = a.client.end!.reward!, rival = a.client.rival.id; expect(r.rookie!.left).toBe(9); expect(r.coins).toBeGreaterThanOrEqual(r.rookie!.coins); expect((await call<Profile>(a.token, 'me'))).toMatchObject({ coins: 600 + r.coins, rookie: 9, piggy: 1 });
    await expect.poll(() => {const again=a.client.again;return !!again&&(!again.open||again.wants[a.client.match!.cpu!]);}, { timeout: 8000 }).toBe(true);
    if (a.client.again!.open) {
      a.client.want(); await expect.poll(() => a.client.end, { timeout: 8000 }).toBeNull(); expect(a.client.rival.id).toBe(rival); expect((await call<Profile>(a.token, 'me')).coins).toBe(600 + r.coins);
      await expect.poll(() => a.client.spec?.n, { timeout: 8000 }).toBe(0); a.leave(); await sleep(800); expect((await call<Profile>(a.token, 'me'))).toMatchObject({ coins: 600 + r.coins, streak: 0 });
    }
    a.stop();
  }, 200_000);
  it('gives free coins once', async () => { const t = await join('dry'), one = await call<Profile>(t, 'refill', {}), two = await call<Profile>(t, 'refill', {}); expect(one.coins).toBe(700); expect(two.coins).toBe(700); expect(one.refillAt).toBeGreaterThan(one.now); });
  it('trains a card and sells one of the day', async () => {
    const t = await join('trainer'), me = await call<Profile>(t, 'train', { card: 'sato', level: 1 }); expect(me).toMatchObject({ coins: 550, owned: { sato: 2 } }); expect((await call<Profile>(t, 'train', { card: 'sato', level: 1 })).coins).toBe(550); expect(await call(t, 'train', { card: 'zero', level: 0 })).toEqual({ error: 'bad' });
    const [three, , five] = shelfOf(dayOf(me.now)); expect(await call(t, 'buy', { card: five!.card.id })).toEqual({ error: 'coins' }); expect(await call(t, 'buy', { card: three!.card.id })).toMatchObject({ card: { isNew: true }, profile: { coins: 50, bought: [three!.card.id] } }); expect(await call(t, 'piggy', {})).toEqual({ error: 'bad' });
  });
  it('draws cards, but not for an app that shows other odds', async () => { const t = await join('luck'); expect(await call(t, 'draw', { n: 10, key: 'live-0000000' })).toEqual({ error: 'old' }); const r = await call<DrawReply>(t, 'draw', { n: 10, key: 'live-0000001', odds: ODDS_SHOWN }); expect(r.cards).toHaveLength(10); expect(await call(t, 'draw', { n: 10, key: 'live-0000002', odds: ODDS_SHOWN })).toEqual({ error: 'coins' }); });
});
