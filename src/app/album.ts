import { CARDS, MAX_LEVEL, strengthOf, type Card, type Owned, type Rarity } from '../core/cards';
import { cardText, type Lang } from '../i18n';
import type { FormId } from '../core/motion/forms';
import type { Technique } from '../core/types';

export interface AlbumOptions { filter: 'all' | 'owned' | 'missing' | 'max'; order: 'rarity' | 'strength'; query: string; rarity: Rarity | 'all'; signature: Technique | 'any'; form: FormId | 'any' }
// A transient return point for a card detail or free trial. Never persisted.
export interface AlbumBrowsing {options:Readonly<AlbumOptions>;limit:number;expanded:boolean;scrollTop:number}
export const ALBUM_DEFAULT: AlbumOptions = {filter:'all',order:'rarity',query:'',rarity:'all',signature:'any',form:'any'};
const normalized = (s: string) => s.normalize('NFKC').trim().toLowerCase();

/** The album is a local view. Never change ownership, squad or the ordering of the underlying catalog. */
export function albumCards(kind: Card['kind'], owned: Owned, lang: Lang, options: AlbumOptions): Card[] {
  const query = normalized(options.query), has = (c: Card) => !!owned[c.id];
  const strength = (c: Card) => strengthOf(c,owned[c.id] ?? 1);
  return CARDS.filter(c => {
    if (c.kind !== kind || (options.filter === 'owned' && !has(c)) || (options.filter === 'missing' && has(c)) || (options.filter === 'max' && owned[c.id] !== MAX_LEVEL)) return false;
    // Rarity is already visible on the silhouette. The kick/form are not.
    if (options.rarity !== 'all' && c.rarity !== options.rarity) return false;
    if (c.kind === 'taker' && (options.signature !== 'any' || options.form !== 'any')) {
      if (!has(c) || (options.signature !== 'any' && c.signature !== options.signature)
        || (options.form !== 'any' && c.profile.form !== options.form)) return false;
    }
    // Locked cards are silhouettes; searches must not disclose their names.
    return !query || (has(c) && [cardText(lang,c.profile,'name'),c.profile.name.en,c.profile.name.ja].some(name=>normalized(name).includes(query)));
  }).sort((a,b) =>
    Number(has(b))-Number(has(a)) ||
    (options.order === 'strength' && has(a) && has(b) ? strength(b)-strength(a) : 0) ||
    b.rarity-a.rarity || strength(b)-strength(a)
  );
}
