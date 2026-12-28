import {Capacitor} from '@capacitor/core';
import type {CountEvent} from '../core/count';
import {dayOf} from '../core/economy';
import {SERVER} from './club';

const KEY='pk-count';
/** Days (dayOf) on which this device was first seen (-1: before counting began) and last sent each daily word. */
interface Marks {first?:number;open?:number;d1?:number;d7?:number;match?:number}

/** null: nothing is counted here. */
function place():'web'|'app'|null{
  if(new URLSearchParams(location.search).has('offline'))return null;
  if(!Capacitor.isNativePlatform())return 'web';
  return SERVER?'app':null;
}
/** Fire and forget: counting never gets in the way of the game. */
export function countEvent(event:CountEvent):void{
  try{
    const at=place();if(!at)return;
    void fetch(`${SERVER}/api/count`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({place:at,event}),keepalive:true}).catch(()=>undefined);
  }catch{/* No network API. */}
}
/** Words sent at most once a day per device; without a place for the marks they are not sent at all. */
function daily(pick:(marks:Marks,today:number)=>CountEvent[]):void{
  try{
    if(!place())return;
    const marks=JSON.parse(localStorage.getItem(KEY)??'{}') as Marks,events=pick(marks,dayOf(Date.now()));
    if(!events.length)return;
    localStorage.setItem(KEY,JSON.stringify(marks));
    events.forEach(countEvent);
  }catch{/* Storage is blocked or broken. */}
}
/** `returning`: the device had played before it was first marked, so it is not new. */
export function countOpen(returning:boolean):void{
  daily((m,today)=>{
    const events:CountEvent[]=[];
    if(m.first===undefined){m.first=returning?-1:today;if(!returning)events.push('new');}
    if(m.open!==today){m.open=today;events.push('open');}
    for(const [key,after] of [['d1',1],['d7',7]] as const)if(m.first>=0&&today-m.first===after&&m[key]===undefined){m[key]=today;events.push(key);}
    return events;
  });
}
/** The day's first match that was played to the end. */
export function countMatch():void{
  daily((m,today)=>{if(m.match===today)return [];m.match=today;return ['match'];});
}
