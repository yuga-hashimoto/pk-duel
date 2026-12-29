import { PROTOCOL } from '../src/core/duel/protocol';
import type { Accounts } from './accounts';
import { CATALOG_HEADER, CATALOG_REVISION } from '../src/core/catalog';

/** Public resources and account controls do not return a card catalog.
 * Existing admin, webhook, photo and account authorization still applies. */
function independent(method:string,path:string):boolean {
  return (method==='GET'&&(['config','nonce','admob'].includes(path)||path.startsWith('photo/')))
    || (method==='POST'&&['revenuecat','logout','delete'].includes(path))
    || path.startsWith('admin/');
}

/** Called before parsing a game request, authenticating or refreshing an
 * account. An outdated client cannot receive unknown IDs, spend coins, claim
 * rewards or write its older squad over the actual stored one. Queue uses its
 * existing WebSocket protocol version instead of a custom header. */
export function catalogRejection(req:Request,path:string):Response|null {
  if(independent(req.method,path)||req.headers.get(CATALOG_HEADER)===CATALOG_REVISION)return null;
  return Response.json({error:'old'},{status:409});
}

/** Internal room RPCs may briefly cross versions during a rolling deployment. */
export const currentRoomProtocol=(version:unknown):boolean=>version===PROTOCOL;

/**
 * An already-booked legacy match can still finish and credit the same
 * result once. The old room must not receive an unknown card ID. The actual
 * card, if any, remains credited to the player's account and appears after
 * updating the app. Every accepted room, even a free friendly, has a
 * receipt or a retained settlement; an unbooked report never pays again.
 */
export function settleCatalogRoom(accounts:Pick<Accounts,'hasMatchBooking'|'settle'>,protocol:unknown,...args:Parameters<Accounts['settle']>):ReturnType<Accounts['settle']>{
  const compatible=currentRoomProtocol(protocol);
  // Previously shipped booked rooms (including protocol 6 from v0.16)
  // may finish exactly once after an upgrade. The absent marker is the old
  // protocol 5-era RPC. Never settle a future-version room after a rollback.
  const legacy=protocol===undefined||protocol===5||protocol===6;
  if((!compatible&&!legacy)||!accounts.hasMatchBooking(args[0]))return [null,null];
  const rewards=accounts.settle(...args);
  return compatible?rewards:rewards.map(r=>r?.card?{...r,card:null}:r) as ReturnType<Accounts['settle']>;
}

/** A legacy room may finish; it may never reserve a new match. 'coins' is
 * the already-shipped rematch-denial sentinel understood by legacy rooms. */
export function renewCatalogRoom<T>(protocol:unknown,renew:()=>T):T|'coins'{
  return currentRoomProtocol(protocol)?renew():'coins';
}
