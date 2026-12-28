import {Capacitor} from '@capacitor/core';
import {SERVER} from '../app/club';
import {inviteQuery,linkBase,linkLang,type Invite} from '../app/invite';
import {useGame} from '../app/store';

/** The game's address, or the invitation's; null where there is nothing to link to. A Japanese
 * player's plain address says so, so that its preview is Japanese too. */
export function useGameLink(invite?:Invite):string|null{
  const lang=useGame(s=>s.lang),base=linkBase(Capacitor.isNativePlatform(),SERVER,location);
  if(!base)return null;
  if(invite)return base+inviteQuery(invite,linkLang(lang));
  return linkLang(lang)==='ja'?`${base}?l=ja`:base;
}
