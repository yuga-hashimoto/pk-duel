import { KEEPER_FIGURES, MAX_LEVEL, strengthOf, TAKER_FIGURES, type Card } from '../core/cards';
import { useGame } from '../app/store';
import { cardText, type Key } from '../i18n';
import { useT } from './hooks';

export const portrait = (id: string): string => `./cards/${id}.webp?v=4`;
export const figureKeys = (c: Card): readonly Key[] => (c.kind === 'taker' ? TAKER_FIGURES : KEEPER_FIGURES).map((f) => `f_${f}` as Key);
export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n}`}>{'★'.repeat(n)}</span>;

/** A player as a collectible card: the character, the colour of the rarity and one number, the strength. Unknown cards are dark shapes. */
export function CardFace({ card, level = 1, hidden = false }: { card: Card; level?: number; hidden?: boolean }) {
  const t = useT(), lang = useGame((s) => s.lang), n = hidden ? '?' : strengthOf(card, level), max=!hidden&&level===MAX_LEVEL;
  return (
    <article className={`card r${card.rarity} ${hidden ? 'dark' : max?'max-level':''}`} aria-label={hidden ? t('unknown') : `${cardText(lang, card.profile, 'name')} ${n}${max?' · MAX':''}`}>
      <div className="metal"><div className="paper"><img src={portrait(card.id)} alt="" loading="lazy" draggable={false} width={360} height={440} /></div><b data-n={n}>{n}</b><i className="shine" />{max&&<span className="max-badge">MAX</span>}</div>
    </article>
  );
}
