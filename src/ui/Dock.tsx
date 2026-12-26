import { useClub } from '../app/club';
import { useGame, type Screen } from '../app/store';
import type { Profile } from '../core/account';
import { cardOf, membersOf } from '../core/cards';
import { PIGGY, trainPrice, VENUES } from '../core/economy';
import { waiting } from './Road';
import type { Key } from '../i18n';
import { useCtl, useT } from './hooks';

/** The next level of this card, if it can be paid right now. */
export function trainable(p: Profile, id: string): boolean { const has = p.owned[id], price = has ? trainPrice(cardOf(id)!, has) : null; return price !== null && price <= p.coins; }

const PLACES: readonly { to: Screen; name: Key; icon: string; news: (p: Profile) => boolean }[] = [
  { to: 'title', name: 'home', icon: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z', news: (p) => waiting(p) > 0 },
  { to: 'lobby', name: 'friends', icon: 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8.5 0a3.2 3.2 0 1 0 0-6.4M1 21c0-5 3-8 7-8s7 3 7 8zm16 0h6c0-4-2-7-5.5-7.2', news: () => false },
  // A match has to stay affordable, otherwise the dot would talk people out of their stake.
  { to: 'team', name: 'cards', icon: 'M4 6.5 13 3l5 14-9 3.500zM16.5 5H21v14h-2', news: (p) => membersOf(p.squad).some((id) => trainable({ ...p, coins: p.coins - VENUES[0].stake }, id)) },
  { to: 'ranking', name: 'ranking', icon: 'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3c0 4 1.5 6 4.5 6.500M17 5h4c0 4-1.5 6-4.5 6.500M10.5 15h3v3h3v3h-9v-3h3z', news: () => false },
  { to: 'shop', name: 'shop', icon: 'M2 3h3.500l1 3H22l-2.5 9H8.500L6 6M10 21a1.7 1.7 0 1 0 0-3.400A1.7 1.7 0 0 0 10 21zm8 0a1.7 1.7 0 1 0 0-3.400A1.7 1.7 0 0 0 18 21z', news: (p) => p.tickets > 0 || p.singles > 0 || p.piggy >= PIGGY.matches },
];
export const DOCKED: readonly Screen[] = PLACES.map((p) => p.to);

/** The five places of the game, always in the same spot under the thumb. */
export function Dock() {
  const t = useT(), ctl = useCtl(), at = useGame((s) => s.screen), p = useClub((s) => s.profile), online = useClub((s) => s.net === 'online'), ready = useGame((s) => s.settings.tutorialDone && s.duel?.phase !== 'seeking');
  if (!ready || !DOCKED.includes(at)) return null;
  return <nav className="dock" data-menu>{PLACES.map(({ to, name, icon, news }) => <button key={to} aria-current={to === at ? 'page' : undefined} data-dot={online && to !== at && news(p) ? '' : undefined} onClick={() => (to === 'lobby' ? ctl.toLobby() : useGame.getState().set({ screen: to }))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg><span>{t(name)}</span></button>)}</nav>;
}
