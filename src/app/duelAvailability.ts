import type {Duel} from './store';

/** A finished table can remain connected for farewells after rematch closes.
 * Local departure is distinct from a server-confirmed opponent departure. */
export function duelTableAvailable(d:Duel|null|undefined):boolean{
  return !!d?.match&&!d.tableClosed&&!d.away&&!d.broken&&d.again?.why!=='left';
}
/** A rematch request is valid only after the server actually opened it.
 * The intervening result screen can show a disabled placeholder. */
export function duelRematchState(d:Duel|null|undefined):'ready'|'pending'|'closed' {
  if(!d||d.phase!=='over'||d.mode==='weekly'||d.result?.reason!=='score'||!duelTableAvailable(d))return 'closed';
  return d.again===null?'pending':d.again.open?'ready':'closed';
}
