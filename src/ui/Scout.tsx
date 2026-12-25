import { useEffect, useMemo, useRef, useState } from 'react';
import { ClubError, useClub } from '../app/club';
import { useGame } from '../app/store';
import { cardOf } from '../core/cards';
import { featuredOf, ODDS, PITY, PRICE, weekOf, type Drawn } from '../core/economy';
import type { ApiError } from '../core/account';
import { CardFace, Stars } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';
import { NetGate, Panel, Purse } from './Menus';
import type { Key } from '../i18n';
import { CardDetail, CardTabs } from './Team';

/** crypto.randomUUID only exists on https pages. */
const wish = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function Scout() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), p = useClub((s) => s.profile), [cards, setCards] = useState<readonly Drawn[] | null>(null), [busy, setBusy] = useState(false), [why, setWhy] = useState<ApiError | null>(null), [odds, setOdds] = useState(false), [look, setLook] = useState(false);
  const star = featuredOf(weekOf(p.now || 0)), key = useRef<string | null>(null);
  const draw = async (n: 1 | 10) => {
    if (busy) return; setBusy(true); setWhy(null); key.current ??= wish(); // a repeated try after a lost answer is the same wish
    try { const r = await ctl.club.draw(n, key.current); key.current = null; setCards(r.cards); } catch (e) { const w = e instanceof ClubError ? e.why : 'busy'; if (w !== 'offline') key.current = null; setWhy(w); } finally { setBusy(false); }
  };
  if (cards) return <Opening cards={cards} onDone={() => setCards(null)} />;
  if (look) return <CardDetail card={star} onClose={() => setLook(false)} />;
  return (
    <Panel wide title={t('cards')} aside={<Purse />}>
      <CardTabs at="scout" />
      <NetGate>
        <section className={`star r${star.rarity}`}><button onClick={() => setLook(true)} aria-label={t('details')}><CardFace card={star} /></button><div><h3>{t('featured')}</h3><h2>{star.profile.name[lang]}</h2><p>{star.profile.note[lang]}</p><p className="note">{t('featuredD')}</p></div></section>
        <section className="draws">
          <button className="big" data-primary disabled={busy || (!p.tickets && p.coins < PRICE.ten)} onClick={() => void draw(10)}><b>{busy ? t('opening') : t(p.tickets ? 'drawFree' : 'draw10')}</b><span>{p.tickets ? t('free') : `${PRICE.ten} ${t('coins')}`}</span></button>
          <button className="line" disabled={busy || p.coins < PRICE.one} onClick={() => void draw(1)}><b>{t('draw1')}</b><span>{PRICE.one} {t('coins')}</span></button>
          <p className="note">{t('ten3')} {t('pityN', { n: PITY - p.pity })}</p>
          {why ? <p className="warn" role="alert">{t(`e_${why}` as Key)}</p> : !p.tickets && p.coins < PRICE.one && <p className="note">{t('poor')}</p>}
        </section>
        <section><button className="more" aria-expanded={odds} onClick={() => setOdds(!odds)}>{t('oddsT')}</button>{odds && <><ul className="bars odds">{([5, 4, 3, 2, 1] as const).map((r) => <li key={r}><span><Stars n={r} /></span><i><u style={{ width: `${ODDS[r] * 2}%` }} /></i><b>{ODDS[r]}%</b></li>)}</ul><p className="note">{t('oddsNote', { p: ODDS[5] })}</p></>}</section>
      </NetGate>
    </Panel>
  );
}

/** One card after the other, the best last. Rare ones walk out on the pitch before their card is shown. */
export function Opening({ cards, onDone }: { cards: readonly Drawn[]; onDone: () => void }) {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), order = useMemo(() => [...cards].sort((a, b) => cardOf(a.id)!.rarity - cardOf(b.id)!.rarity), [cards]);
  const [i, setI] = useState(0), [stage, setStage] = useState<'back' | 'walk' | 'face'>('back'), all = i >= order.length, d = order[Math.min(i, order.length - 1)]!, c = cardOf(d.id)!, big = c.rarity >= 4; useMenuNav(true);
  useEffect(() => { if (all) { ctl.showcase(null); return; } if (stage === 'walk') { const x = setTimeout(() => setStage('face'), c.rarity === 5 ? 3000 : 1900); return () => clearTimeout(x); } }, [stage, all, c.rarity, ctl]);
  useEffect(() => () => ctl.showcase(null), [ctl]);
  const next = () => {
    if (all) return;
    if (stage === 'back') { ctl.sound(big ? 'cheer' : 'confirm'); if (big) { ctl.showcase(c.id); setStage('walk'); } else setStage('face'); } else if (stage === 'walk') setStage('face'); else { ctl.showcase(null); setStage('back'); setI(i + 1); }
  };
  if (all) return <main className="opening sum" data-menu><h2>{t('done')}</h2><div className="album">{[...order].reverse().map((x, k) => <div key={k}><CardFace card={cardOf(x.id)!} level={x.level} /><Gain d={x} /></div>)}</div><button className="big" data-primary onClick={onDone}><b>{t('close')}</b></button></main>;
  return (
    <main className={`opening r${c.rarity} ${stage}`} data-menu onClick={next}>
      <p className="count">{i + 1} / {order.length}</p>
      {stage === 'back' && <button className={`pack r${c.rarity}`} key={i} data-primary aria-label={t('tapOpen')}><i /><span>PK DUEL</span></button>}
      {stage === 'walk' && <div className="walk"><Stars n={c.rarity} /><strong>{c.profile.tag[lang]}</strong></div>}
      {stage === 'face' && <div className="reveal" key={`f${i}`}><CardFace card={c} level={d.level} /><Gain d={d} /></div>}
      <footer><span>{t(stage === 'back' ? 'tapOpen' : 'next')}</span>{order.length > 1 && <button onClick={(e) => { e.stopPropagation(); ctl.showcase(null); setI(order.length); }}>{t('skipAll')}</button>}</footer>
    </main>
  );
}
export function Gain({ d }: { d: Drawn }) { const t = useT(); return <em className={d.isNew ? 'gain new' : 'gain'}>{d.isNew ? t('isNew') : d.coins ? t('refund', { n: d.coins }) : `${t('levelUp')} ${t('levelN', { n: d.level })}`}</em>; }
