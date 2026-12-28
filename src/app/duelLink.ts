import type { ApiError, QueueHello, QueueMsg } from '../core/account';
import { CALL_OFF, INVITE } from '../core/arrival';
import { DuelClient } from '../core/duel/client';
import { PROTOCOL, validEmote, type EmotePreset, type ServerMsg } from '../core/duel/protocol';
import type { PkWorld } from '../core/world';
import { socketUrl } from './club';

export type LinkState = { at: 'seeking'; code: string | null } | { at: 'playing' } | { at: 'failed'; why: ApiError } | /** the match is over and so is the line: no rematch */ { at: 'gone' };
export type Seek = Pick<QueueHello, 'mode' | 'code' | 'venue' | 'maxStake' | 'target'>;
const RETRY = 1200, GIVE_UP = 14_000, QUEUE_DEADLINE = 30_000, TRIES = 3, HOST_RETRY = 2500;

/** The sockets of one match: queue, then room, with a new try whenever the line breaks. */
export class DuelLink {
  readonly client: DuelClient;
  private queue: WebSocket | null = null; private awaitingQueue=false; private room: WebSocket | null = null; private confirmedRoom:WebSocket|null=null; private where: { id: string; ticket: string } | null = null; private closed = false; /** the invitation this device has sent out; it outlives a broken line */ private hosting: { code: string; until: number } | null = null; private lostAt: number | null = null; private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(world: PkWorld, private readonly token: string, private readonly tell: (s: LinkState) => void) {
    this.client = new DuelClient(world, (m) => { if (this.room&&this.confirmedRoom===this.room&&this.room.readyState===WebSocket.OPEN) this.room.send(JSON.stringify(m)); }, () => performance.now());
  }
  private later(ms: number, f: () => void): void { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) f(); }, ms); this.timers.add(t); }

  seek(what: Seek): void {
    if(this.closed||this.queue||this.where||this.awaitingQueue)return;
    this.awaitingQueue=true;
    // A silent initial connection is not a legitimate matchmaking wait. Bound
    // the entire handshake (including retries), but leave acknowledged friend
    // codes and server-managed waiting times alone. Do not resubmit on timeout.
    this.later(QUEUE_DEADLINE,()=>{if(this.awaitingQueue&&!this.hosting)this.fail('offline');});
    this.tell({ at: 'seeking', code: null }); this.ask(what, TRIES);
  }
  /** The line may break before the server has said anything, for example when a slow phone was busy for longer than the server waits for a hello: then ask again. */
  private ask(what: Seek, left: number): void {
    if(this.closed||this.queue||this.where||!this.awaitingQueue)return;
    const q = (this.queue = new WebSocket(socketUrl('/api/queue')));
    const current=()=>!this.closed&&this.queue===q&&q.readyState===WebSocket.OPEN&&!this.where;
    q.onopen = () => {if(current())q.send(JSON.stringify({ token: this.token, ...what, protocol: PROTOCOL } satisfies QueueHello));};
    q.onmessage = (e) => {
      if(!current())return;
      let m:QueueMsg;try{m=JSON.parse(String(e.data)) as QueueMsg;}catch{return;}
      if(!m||typeof m!=='object')return;
      if(m.k==='waiting'&&(m.code===undefined||typeof m.code==='string')){
        this.awaitingQueue=false;
        if(m.code&&!what.target)this.hosting={code:m.code,until:this.hosting?.code===m.code?this.hosting.until:performance.now()+INVITE};
        this.tell({at:'seeking',code:m.code??null});
      }else if(m.k==='fail'&&typeof m.why==='string'){
        this.awaitingQueue=false;this.fail(m.why);
      }else if(m.k==='room'&&typeof m.id==='string'&&m.id&&typeof m.ticket==='string'&&m.ticket){
        this.awaitingQueue=false;this.where=m;this.enter();
      }
    };
    q.onclose = () => { if(this.queue!==q)return;this.queue=null;if (this.where || this.closed) return; if (this.hosting) { this.awaitingQueue=true; if (!this.away) this.later(HOST_RETRY, () => this.host()); } else if (!this.awaitingQueue || left <= 0) this.fail('offline'); else this.later(RETRY, () => this.ask(what, left - 1)); };
  }
  private away = false;
  /** Asks for the invitation that is already with a friend, never for a new one. */
  private host(): void {
    const h=this.hosting;if(!h||this.away||this.closed||this.queue||this.where)return;
    if(performance.now()>=h.until){this.fail('code');return;}
    this.awaitingQueue=true;this.ask({mode:'friend',code:h.code},0);
  }
  /** A phone that shows another app may keep a dead line open: a friend would be sent to a match whose host never comes.
   * So the line is given up on leaving, the server keeps the invitation, and coming back finds the friend. */
  setAway(away: boolean): void {
    if(this.away===away)return;this.away=away;
    if(!this.hosting||this.where||this.closed)return;
    if(away)this.queue?.close();else this.host();
  }
  private fail(why: ApiError): void { if (this.closed) return; this.close(); this.tell({ at: 'failed', why }); }

  private enter(): void {
    if(this.closed||this.room||!this.where)return;
    // A TCP/WebSocket open is not a seat assignment. Budget the entire
    // connection/reconnect until the server accepts the ticket and sends match.
    this.lostAt??=performance.now();
    const remaining=GIVE_UP-(performance.now()-this.lostAt);
    if(remaining<=0){this.fail('offline');return;}
    const { id, ticket } = this.where, s = (this.room = new WebSocket(socketUrl(`/api/room/${id}`)));
    const current=()=>!this.closed&&this.room===s&&s.readyState===WebSocket.OPEN;
    this.later(remaining,()=>{if(this.room===s&&this.confirmedRoom!==s)this.fail('offline');});
    s.onopen = () => { if(current())s.send(JSON.stringify({ticket,protocol:PROTOCOL})); };
    s.onmessage = (e) => {
      if(!current())return;
      let m:ServerMsg;try{m=JSON.parse(String(e.data)) as ServerMsg;}catch{return;}
      if(!m||typeof m!=='object')return;
      if(this.confirmedRoom!==s){
        // DuelRoom.join sends match first, even when resuming an ended match.
        if(m.k!=='match')return;
        this.confirmedRoom=s;this.lostAt=null;this.tell({at:'playing'});
        for(let i=0;i<6;i++)this.later(60+i*180,()=>{if(current())this.client.ping();});
        this.beat(s);
      }
      this.client.receive(m);
    };
    s.onclose = (e) => {
      if (this.closed || this.room !== s) return;this.room=null;this.confirmedRoom=null;
      if(this.client.end){this.tell({at:'gone'});return;}
      if(e?.code===1008&&e.reason==='old'){this.fail('old');return;}
      this.lostAt??=performance.now();
      const left=GIVE_UP-(performance.now()-this.lostAt);
      if(left<=0)this.fail('offline');else this.later(Math.min(RETRY,left),()=>this.enter());
    };
  }
  private beat(s: WebSocket): void { this.later(2500, () => { if (this.room !== s || s.readyState !== WebSocket.OPEN) return; this.client.ping(); this.beat(s); }); }
  get broken(): boolean { return this.lostAt !== null; }
  get canSendRoom():boolean{return !this.closed&&!!this.room&&this.confirmedRoom===this.room&&this.room.readyState===WebSocket.OPEN;}
  leave(): void { if (this.room?.readyState === WebSocket.OPEN && !this.client.end) this.room.send('{"k":"leave"}'); this.close(); }
  emote(i: number, preset?: EmotePreset): boolean { if (!validEmote(i,preset) || !this.room || this.confirmedRoom!==this.room || this.room.readyState!==WebSocket.OPEN) return false; try { this.room.send(JSON.stringify({ k: 'emote', i, preset })); return true; } catch { return false; } }
  close(): void { if (this.hosting && !this.where && this.queue?.readyState === WebSocket.OPEN) try { this.queue.send(CALL_OFF); } catch { /* it runs out by itself */ } this.closed = true;this.confirmedRoom=null; this.timers.forEach(clearTimeout); this.timers.clear(); this.queue?.close(); this.room?.close(); }
}

