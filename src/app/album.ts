import { CARDS, strengthOf, type Card, type Owned } from '../core/cards';
import { cardText, type Lang } from '../i18n';

export interface AlbumOptions { filter: 'all' | 'owned' | 'missing'; order: 'rarity' | 'strength'; query: string }
export const ALBUM_DEFAULT: AlbumOptions = {filter:'all',order:'rarity',query:''};
const normalized = (s: string) => s.normalize('NFKC').trim().toLowerCase();

/** The album is a local view. Never change ownership, squad or the ordering of the underlying catalog. */
export function albumCards(kind: Card['kind'], owned: Owned, lang: Lang, options: AlbumOptions): Card[] {
  const query = normalized(options.query), has = (c: Card) => !!owned[c.id];
  const strength = (c: Card) => strengthOf(c,owned[c.id] ?? 1);
  return CARDS.filter(c => {
    if (c.kind !== kind || (options.filter === 'owned' && !has(c)) || (options.filter === 'missing' && has(c))) return false;
    // Locked cards are silhouettes; searches must not disclose their names.
    return !query || (has(c) && [cardText(lang,c.profile,'name'),c.profile.name.en,c.profile.name.ja].some(name=>normalized(name).includes(query)));
  }).sort((a,b) =>
    Number(has(b))-Number(has(a)) ||
    (options.order === 'strength' && has(a) && has(b) ? strength(b)-strength(a) : 0) ||
    b.rarity-a.rarity || strength(b)-strength(a)
  );
}
