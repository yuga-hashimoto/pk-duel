import { KEEPER_FIGURES, MAX_LEVEL, strengthOf, figuresOf, TAKER_FIGURES, type Card } from '../core/cards';
import { useGame } from '../app/store';
import { cardText, type Key } from '../i18n';
import { useT } from './hooks';
import { KickIcon } from './Kicks';

export const portrait = (id: string): string => `./cards/${id}.webp?v=2`;
export const figureKeys = (c: Card): readonly Key[] => (c.kind === 'taker' ? TAKER_FIGURES : KEEPER_FIGURES).map((f) => `f_${f}` as Key);
export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n}`}>{'★'.repeat(n)}</span>;

/** Names keep one line; the longer they are, the smaller. Chinese, Japanese and Korean characters are twice as wide. */
const fitName = (s: string): string => { const w = [...s.replace(/\p{M}/gu, '')].reduce((n, c) => n + (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(c) ? 2 : 1), 0); return w > 21 ? 'tiny' : w > 17 ? 'long' : ''; };

/** A player as a collectible card. `size`: `mini` shows only face, number and name. Unknown cards are dark shapes. */
export function CardFace({ card, level = 1, size = 'full', hidden = false }: { card: Card; level?: number; size?: 'full' | 'mini'; hidden?: boolean }) {
  const t = useT(), lang = useGame((s) => s.lang), f = figuresOf(card, level), keys = figureKeys(card), name = cardText(lang, card.profile, 'name');
  return (
    <article className={`card r${card.rarity} ${size} ${hidden ? 'dark' : ''}`} aria-label={hidden ? t('unknown') : `${name} ${strengthOf(card, level)}`}>
      <div className="paper"><i className="shine" />
        <img src={portrait(card.id)} alt="" loading="lazy" draggable={false} width={360} height={440} />
        <header><span>{t(card.kind === 'taker' ? 'posTaker' : 'posKeeper')}{card.kind==='taker' && !hidden ? ' · ' + (card.profile.foot==='left'?'L':'R') : ''}</span>{card.kind === 'taker' && !hidden && <KickIcon kind={card.signature} />}</header>
        {level > 1 && !hidden && <em className="lv">{level >= MAX_LEVEL ? 'MAX' : `+${level - 1}`}</em>}
        <footer><strong className={fitName(name)}>{hidden ? t('unknown') : name}</strong>
          {size === 'full' && !hidden && <ul>{keys.map((k, i) => <li key={k}><b>{f[i]}</b>{t(k)}</li>)}</ul>}
          <div className="card-meta"><Stars n={card.rarity} /><b><small>{hidden ? '' : t('strength')} </small>{hidden ? '?' : strengthOf(card, level)}</b></div></footer>
      </div>
    </article>
  );
}

