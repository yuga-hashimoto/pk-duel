import {COUNT_EVENTS,COUNT_PLACES} from '../src/core/count';
import {dayOf} from '../src/core/economy';

/** Counts from one network in an hour, and how many networks are remembered at once. */
const PER_HOUR=1000,WINDOW=3_600_000,ADDRESSES=5000,DAYS=60;

/** Daily totals only: no account, address or device is ever written down. */
export class Stats {
  private readonly seen=new Map<string,{n:number;until:number}>();
  constructor(private readonly sql:SqlStorage,private readonly now:()=>number=Date.now){
    sql.exec('CREATE TABLE IF NOT EXISTS stats (day INTEGER NOT NULL, place TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,place,event))');
  }
  /** Stops floods; kept in memory only. */
  mayCount(network:string):boolean{
    const t=this.now(),j=this.seen.get(network);
    if(j&&j.until>=t)return ++j.n<=PER_HOUR;
    this.seen.delete(network);
    // Insertion order: the first entry is the oldest window.
    if(this.seen.size>=ADDRESSES)this.seen.delete(this.seen.keys().next().value!);
    this.seen.set(network,{n:1,until:t+WINDOW});return true;
  }
  get networks():number{return this.seen.size;}
  add(place:unknown,event:unknown):boolean{
    if(!(COUNT_PLACES as readonly unknown[]).includes(place)||!(COUNT_EVENTS as readonly unknown[]).includes(event))return false;
    this.sql.exec('INSERT INTO stats (day,place,event,n) VALUES (?,?,?,1) ON CONFLICT(day,place,event) DO UPDATE SET n=n+1',dayOf(this.now()),place as string,event as string);
    return true;
  }
  recent(){
    return this.sql.exec<{date:string;place:string;event:string;n:number}>("SELECT date(day*86400,'unixepoch') AS date,place,event,n FROM stats WHERE day>? ORDER BY day DESC,place,event",dayOf(this.now())-DAYS).toArray();
  }
}
