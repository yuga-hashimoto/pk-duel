import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueueMsg } from '../core/account';
import type { PkWorld } from '../core/world';
import { DuelLink, type LinkState } from './duelLink';
import type {ServerMsg} from '../core/duel/protocol';
import {GameController} from './controller';
import {useGame} from './store';

/** A line whose other end is the test. */
class Line {
  static readonly OPEN = 1; static all: Line[] = [];
  readyState = 0; sent: Record<string, unknown>[] = []; onopen: (() => void) | null = null; onclose: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  constructor(readonly url: string) { Line.all.push(this); }
  send(s: string): void { this.sent.push(JSON.parse(s) as Record<string, unknown>); }
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(m: QueueMsg|ServerMsg): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  close(): void { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.(); }
}

describe('looking for an opponent', () => {
  let told: LinkState[], link: DuelLink; const last = () => told[told.length - 1], line = () => Line.all[Line.all.length - 1]!;
  beforeEach(() => { vi.useFakeTimers(); Line.all = []; told = []; vi.stubGlobal('WebSocket', Line); vi.stubGlobal('location', { href: 'https://play.test/' }); link = new DuelLink({} as PkWorld, 'me', (s) => told.push(s)); });
  afterEach(() => { link.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('asks again with the same code when the line breaks before the server has answered', () => {
    link.seek({ mode: 'friend', code: '1234' }); line().close(); expect(last()).toEqual({ at: 'seeking', code: null });
    vi.advanceTimersByTime(2000); expect(Line.all.length).toBe(2); line().open(); expect(line().sent[0]).toMatchObject({ token: 'me', mode: 'friend', code: '1234' });
    line().say({ k: 'room', id: 'r1', ticket: 't' }); expect(line().url).toContain('/api/room/r1'); expect(told.some((s) => s.at === 'failed')).toBe(false);
  });
  it('says so when there is no line at all, after a few tries', () => {
    link.seek({ mode: 'ranked', venue: 'street' }); for (let i = 0; i < 10 && last()?.at !== 'failed'; i++) { line().close(); vi.advanceTimersByTime(2000); }
    expect(last()).toEqual({ at: 'failed', why: 'offline' }); expect(Line.all.length).toBe(4); vi.advanceTimersByTime(20_000); expect(Line.all.length).toBe(4);
  });
  it('never swaps a code that may already be with a friend', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' }); expect(last()).toEqual({ at: 'seeking', code: '7777' });
    line().close(); expect(last()).toEqual({ at: 'failed', why: 'offline' }); vi.advanceTimersByTime(5000); expect(Line.all.length).toBe(1);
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
    const current=Line.all[2]!;current.open();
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
