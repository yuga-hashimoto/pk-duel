import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueueMsg } from '../core/account';
import type { PkWorld } from '../core/world';
import { DuelLink, type LinkState } from './duelLink';
import {PROTOCOL,type ServerMsg} from '../core/duel/protocol';
import {STARTERS,STARTER_CARDS} from '../core/cards';
import {GameController} from './controller';
import {useGame} from './store';

/** A line whose other end is the test. */
class Line {
  static readonly OPEN = 1; static all: Line[] = [];
  readyState = 0; sent: Record<string, unknown>[] = []; onopen: (() => void) | null = null; onclose: ((e?:{code:number;reason:string}) => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  constructor(readonly url: string) { Line.all.push(this); }
  send(s: string): void { this.sent.push(JSON.parse(s) as Record<string, unknown>); }
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(m: QueueMsg|ServerMsg): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  close(code=1000,reason=''): void { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({code,reason}); }
}

const opening:ServerMsg={k:'match',seat:0,players:[{id:'me',name:'Me',rating:1000,squad:STARTERS,levels:STARTER_CARDS},{id:'them',name:'Them',rating:1000,squad:STARTERS,levels:STARTER_CARDS}],cpu:null,friendly:true,stake:0,now:0};

describe('looking for an opponent', () => {
  let told: LinkState[], link: DuelLink; const last = () => told[told.length - 1], line = () => Line.all[Line.all.length - 1]!;
  beforeEach(() => { vi.useFakeTimers(); Line.all = []; told = []; vi.stubGlobal('WebSocket', Line); vi.stubGlobal('location', { href: 'https://play.test/' }); link = new DuelLink({} as PkWorld, 'me', (s) => told.push(s)); });
  afterEach(() => { link.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('allows table commands only after an accepted room handshake and never after local departure',()=>{
    expect(link.canSendRoom).toBe(false);
    link.seek({mode:'friend'});line().open();line().say({k:'room',id:'r',ticket:'t'});
    expect(link.canSendRoom).toBe(false);line().open();expect(link.canSendRoom).toBe(false);
    line().say(opening);expect(link.canSendRoom).toBe(true);
    line().close();expect(link.canSendRoom).toBe(false);
    vi.advanceTimersByTime(2000);line().open();expect(link.canSendRoom).toBe(false);
    line().say(opening);expect(link.canSendRoom).toBe(true);
    link.leave();expect(link.canSendRoom).toBe(false);
  });
  it('asks again with the same code when the line breaks before the server has answered', () => {
    link.seek({ mode: 'friend', code: '1234' }); line().close(); expect(last()).toEqual({ at: 'seeking', code: null });
    vi.advanceTimersByTime(2000); expect(Line.all.length).toBe(2); line().open(); expect(line().sent[0]).toMatchObject({ token: 'me', mode: 'friend', code: '1234', protocol: PROTOCOL });
    line().say({ k: 'room', id: 'r1', ticket: 't' }); expect(line().url).toContain('/api/room/r1'); expect(told.some((s) => s.at === 'failed')).toBe(false);
  });
  it('says so when there is no line at all, after a few tries', () => {
    link.seek({ mode: 'ranked', venue: 'street' }); for (let i = 0; i < 10 && last()?.at !== 'failed'; i++) { line().close(); vi.advanceTimersByTime(2000); }
    expect(last()).toEqual({ at: 'failed', why: 'offline' }); expect(Line.all.length).toBe(4); vi.advanceTimersByTime(20_000); expect(Line.all.length).toBe(4);
  });
  it('never swaps a code that may already be with a friend', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' }); expect(last()).toEqual({ at: 'seeking', code: '7777' });
    line().close(); expect(last()).toEqual({ at: 'seeking', code: '7777' }); vi.advanceTimersByTime(2600); expect(Line.all.length).toBe(2);
    line().open(); expect(line().sent[0]).toMatchObject({ mode: 'friend', code: '7777' }); expect(told.some((s) => s.at === 'failed')).toBe(false);
    line().say({ k: 'room', id: 'r', ticket: 't' }); expect(line().url).toContain('/api/room/r');
  });
  it('gives the line up while another app is shown, and finds the friend on coming back', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' });
    link.setAway(true); expect(line().readyState).toBe(3); vi.advanceTimersByTime(60_000); expect(Line.all.length).toBe(1); expect(last()).toEqual({ at: 'seeking', code: '7777' });
    link.setAway(false); expect(Line.all.length).toBe(2); line().open(); expect(line().sent[0]).toMatchObject({ mode: 'friend', code: '7777' });
  });
  it('ends an invitation that has run out', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' }); link.setAway(true);
    vi.advanceTimersByTime(16 * 60_000); link.setAway(false); expect(last()).toEqual({ at: 'failed', why: 'code' }); expect(Line.all.length).toBe(1);
  });
  it('calls an invitation off when the host gives up, but not a search or a match', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' }); link.close(); expect(line().sent[1]).toEqual({ k: 'cancel' });
    const other = new DuelLink({} as PkWorld, 'me', () => undefined); other.seek({ mode: 'ranked', venue: 'street' }); line().open(); line().say({ k: 'waiting' }); other.close(); expect(line().sent).toHaveLength(1);
  });
  it('leaves a named invitation and a guest as they were: a lost line is said at once', () => {
    link.seek({ mode: 'friend', target: 'pal' }); line().open(); line().say({ k: 'waiting', code: '7777' }); link.setAway(true); expect(line().readyState).toBe(1);
    line().close(); expect(last()).toEqual({ at: 'failed', why: 'offline' });
  });
  it('ends a matchmaking connection that never opens after 30 seconds', () => {
    link.seek({mode:'ranked',venue:'street'});
    vi.advanceTimersByTime(30001);
    expect(last()).toEqual({at:'failed',why:'offline'});
    expect(line().readyState).toBe(3);
    vi.advanceTimersByTime(60000);expect(Line.all).toHaveLength(1);
  });
  it('does not submit a second hello when an opened queue never acknowledges the first', () => {
    link.seek({mode:'friend',code:'1234'});line().open();
    expect(line().sent).toHaveLength(1);
    vi.advanceTimersByTime(30001);
    expect(last()).toEqual({at:'failed',why:'offline'});
    vi.advanceTimersByTime(60000);expect(Line.all).toHaveLength(1);
  });
  it('shares the initial deadline across transport retries', () => {
    link.seek({mode:'ranked',venue:'street'});
    vi.advanceTimersByTime(25000);line().close();vi.advanceTimersByTime(1200);
    expect(Line.all).toHaveLength(2);line().open();
    vi.advanceTimersByTime(3801);
    expect(last()).toEqual({at:'failed',why:'offline'});
    expect(line().readyState).toBe(3);
  });
  it('keeps an acknowledged friend code alive beyond the initial deadline', () => {
    link.seek({mode:'friend'});line().open();line().say({k:'waiting',code:'7777'});
    vi.advanceTimersByTime(60000);
    expect(last()).toEqual({at:'seeking',code:'7777'});
    expect(line().readyState).toBe(1);expect(Line.all).toHaveLength(1);
    line().say({k:'room',id:'r',ticket:'t'});expect(line().url).toContain('/api/room/r');
  });
  it('does not treat malformed data as acknowledgement or a room assignment', () => {
    link.seek({mode:'friend'});line().open();
    for(const data of ['null','[]','{}','{"k":"noise"}','{"k":"room"}','{"k":"room","id":"x"}'])line().onmessage?.({data});
    expect(Line.all).toHaveLength(1);
    vi.advanceTimersByTime(30001);
    expect(last()).toEqual({at:'failed',why:'offline'});
  });
  it('takes a refusal as an answer, and stops when the player gives up', () => {
    link.seek({ mode: 'friend', code: '0000' }); line().open(); line().say({ k: 'fail', why: 'code' }); vi.advanceTimersByTime(5000); expect(last()).toEqual({ at: 'failed', why: 'code' }); expect(Line.all.length).toBe(1);
    const other = new DuelLink({} as PkWorld, 'me', () => undefined); other.seek({ mode: 'ranked', venue: 'street' }); line().close(); other.close(); vi.advanceTimersByTime(5000); expect(Line.all.length).toBe(2);
  });
});

describe('stale matchmaking events',()=>{
  let link:DuelLink,told:LinkState[];
  beforeEach(()=>{
    vi.useFakeTimers();Line.all=[];told=[];
    vi.stubGlobal('WebSocket',Line);vi.stubGlobal('location',{href:'https://play.test/'});
    link=new DuelLink({} as PkWorld,'me',s=>told.push(s));
  });
  afterEach(()=>{link.close();vi.useRealTimers();vi.unstubAllGlobals();});
  it('ignores already queued messages and opens after cancellation',()=>{
    link.seek({mode:'friend',code:'1234'});const q=Line.all[0]!;
    link.close();q.open();q.say({k:'waiting',code:'9999'});q.say({k:'room',id:'late',ticket:'t'});
    expect(q.sent).toHaveLength(0);expect(Line.all).toHaveLength(1);
    expect(told).toEqual([{at:'seeking',code:null}]);
  });
  it('ignores previous queue sockets and duplicate room assignments',()=>{
    link.seek({mode:'friend',code:'1234'});const old=Line.all[0]!;old.close();
    vi.advanceTimersByTime(2000);const q=Line.all[1]!;q.open();
    old.say({k:'room',id:'old',ticket:'t'});expect(Line.all).toHaveLength(2);
    q.say({k:'room',id:'good',ticket:'t'});expect(Line.all).toHaveLength(3);
    q.say({k:'room',id:'duplicate',ticket:'t'});expect(Line.all).toHaveLength(3);
    expect(Line.all[2]!.url).toContain('/api/room/good');
  });
  it('does not apply a stale room message or reconnect handshake after replacement',()=>{
    link.seek({mode:'friend'});const q=Line.all[0]!;q.open();q.say({k:'room',id:'r',ticket:'t'});
    const old=Line.all[1]!;old.open();old.close();vi.advanceTimersByTime(2000);
    const current=Line.all[2]!;current.open();current.say(opening);
    const receive=vi.spyOn(link.client,'receive');const total=told.length;
    old.open();old.say({k:'pong',c:0,s:0});
    expect(receive).not.toHaveBeenCalled();expect(told).toHaveLength(total);
    current.say({k:'pong',c:0,s:0});expect(receive).toHaveBeenCalledOnce();
    link.close();current.say({k:'pong',c:0,s:0});expect(receive).toHaveBeenCalledOnce();
  });
  it('uses only the newest request when a player cancels and seeks again during sign-in',async()=>{
    let finish!:(ok:boolean)=>void;const connect=new Promise<boolean>(r=>{finish=r;});
    const c=Object.create(GameController.prototype) as GameController;
    Object.assign(c,{club:{connect:vi.fn(()=>connect),token:'me'},world:{},stage:'menu',flow:null});
    useGame.getState().set({screen:'title',duel:null});
    const first=c.seek({mode:'friend',code:'1111'});
    c.cancelSeek();
    const second=c.seek({mode:'friend',code:'2222'});
    finish(true);await Promise.all([first,second]);
    expect(Line.all).toHaveLength(1);
    Line.all[0]!.open();expect(Line.all[0]!.sent[0]).toMatchObject({mode:'friend',code:'2222'});
    c.cancelSeek();
  });
  it('does not change a later request when an earlier sign-in failure arrives',async()=>{
    let fail!:(ok:boolean)=>void,ok!:(ok:boolean)=>void;
    const firstConnect=new Promise<boolean>(r=>{fail=r;}),secondConnect=new Promise<boolean>(r=>{ok=r;});
    const c=Object.create(GameController.prototype) as GameController;
    Object.assign(c,{club:{connect:vi.fn().mockReturnValueOnce(firstConnect).mockReturnValueOnce(secondConnect),token:'me'},world:{},stage:'menu',flow:null});
    useGame.getState().set({screen:'title',duel:null});
    const first=c.seek({mode:'friend',code:'1111'}),second=c.seek({mode:'friend',code:'2222'});
    fail(false);await first;
    expect(useGame.getState().duel?.phase).toBe('seeking');
    ok(true);await second;
    expect(Line.all).toHaveLength(1);c.cancelSeek();
  });
});

describe('room confirmation deadline',()=>{
  let link:DuelLink,told:LinkState[];
  beforeEach(()=>{
    vi.useFakeTimers();Line.all=[];told=[];
    vi.stubGlobal('WebSocket',Line);vi.stubGlobal('location',{href:'https://play.test/'});
    link=new DuelLink({} as PkWorld,'me',s=>told.push(s));
  });
  afterEach(()=>{link.close();vi.useRealTimers();vi.unstubAllGlobals();});
  const assign=()=>{link.seek({mode:'friend'});const q=Line.all[0]!;q.open();q.say({k:'room',id:'r',ticket:'test'});return Line.all[1]!;};
  it('bounds repeated opens that close before the room accepts the ticket',()=>{
    assign();
    for(let i=0;i<20&&told.at(-1)?.at!=='failed';i++){
      const r=Line.all.at(-1)!;r.open();r.close();vi.advanceTimersByTime(1200);
    }
    expect(told.at(-1)).toEqual({at:'failed',why:'offline'});expect(told.some(x=>x.at==='playing')).toBe(false);
    const count=Line.all.length;vi.advanceTimersByTime(30000);expect(Line.all).toHaveLength(count);
  });
  it('times out a room that never opens, not just one that emits a close event',()=>{
    const r=assign();
    vi.advanceTimersByTime(14001);
    expect(told.at(-1)).toEqual({at:'failed',why:'offline'});expect(r.readyState).toBe(3);
  });
  it('reports an incompatible room immediately instead of retrying and calling it offline',()=>{
    const r=assign();r.open();r.close(1008,'old');
    expect(told.at(-1)).toEqual({at:'failed',why:'old'});
    vi.advanceTimersByTime(30000);expect(Line.all).toHaveLength(2);
  });
  it('times out an open socket that never sends a confirmed match',()=>{
    const r=assign();r.open();
    expect(r.sent[0]).toEqual({ticket:'test',protocol:PROTOCOL});
    vi.advanceTimersByTime(14001);
    expect(told.at(-1)).toEqual({at:'failed',why:'offline'});expect(r.readyState).toBe(3);
    expect(told.some(x=>x.at==='playing')).toBe(false);
  });
  it('resets the reconnect budget on a confirmed match rather than a transport open',()=>{
    const r=assign();r.open();vi.advanceTimersByTime(13000);
    expect(link.broken).toBe(true);
    r.say(opening);expect(link.broken).toBe(false);expect(told.at(-1)).toEqual({at:'playing'});
    r.close();expect(link.broken).toBe(true);
    vi.advanceTimersByTime(1200);const next=Line.all.at(-1)!;next.open();
    expect(link.broken).toBe(true);
    vi.advanceTimersByTime(3000);next.say(opening);expect(link.broken).toBe(false);
    expect(told.at(-1)).toEqual({at:'playing'});
  });
});

describe('a running match on a line that goes dead',()=>{
  let link:DuelLink,told:LinkState[];
  beforeEach(()=>{
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance','Date']});Line.all=[];told=[];
    vi.stubGlobal('WebSocket',Line);vi.stubGlobal('location',{href:'https://play.test/'});
    link=new DuelLink({} as PkWorld,'me',s=>told.push(s));
  });
  afterEach(()=>{link.close();vi.useRealTimers();vi.unstubAllGlobals();});
  const pong:ServerMsg={k:'pong',c:0,s:0};
  const playing=()=>{link.seek({mode:'friend'});const q=Line.all[0]!;q.open();q.say({k:'room',id:'r',ticket:'test'});const r=Line.all[1]!;r.open();r.say(opening);return r;};
  it('pings every 1.5 s and keeps a line that answers',()=>{
    const r=playing();
    for(let i=0;i<20;i++){vi.advanceTimersByTime(1500);r.say(pong);}
    expect(r.sent.filter(m=>m.k==='ping').length).toBeGreaterThanOrEqual(20);expect(Line.all).toHaveLength(2);expect(link.broken).toBe(false);
  });
  it('abandons a socket that says nothing, without waiting for it to close, and gets back in',()=>{
    const r=playing();r.close=()=>{};
    vi.advanceTimersByTime(4000);expect(Line.all).toHaveLength(2);
    vi.advanceTimersByTime(1000);expect(Line.all).toHaveLength(3);expect(link.broken).toBe(true);expect(link.deadline).toBeLessThanOrEqual(performance.now()+6000);
    r.say(pong);expect(link.broken).toBe(true);
    Line.all[2]!.open();Line.all[2]!.say(opening);expect(link.broken).toBe(false);expect(link.deadline).toBeNull();
  });
  it('gives up ten seconds after the last word, as a lost match',()=>{
    playing();
    vi.advanceTimersByTime(9900);expect(told.at(-1)).toEqual({at:'playing'});
    vi.advanceTimersByTime(200);expect(told.at(-1)).toEqual({at:'failed',why:'lost'});
  });
  it('gives up ten seconds after a close as well, however often it is retried',()=>{
    const r=playing();r.close();
    vi.advanceTimersByTime(9900);expect(told.at(-1)).toEqual({at:'playing'});
    vi.advanceTimersByTime(200);expect(told.at(-1)).toEqual({at:'failed',why:'lost'});
  });
});
