import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../app/store';
import { cardText } from '../i18n';
import { cardOf } from '../core/cards';
import {reducedMotionQuery} from '../render/motionPreference';
import type { Drawn } from '../core/economy';
import { CardFace, Stars } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';

/** One card after the other, the best last. Rare ones walk out on the pitch before their card is shown. */
export function Opening({ cards, onDone }: { cards: readonly Drawn[]; onDone: () => void }) {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), order = useMemo(() => [...cards].sort((a, b) => cardOf(a.id)!.rarity - cardOf(b.id)!.rarity), [cards]);
  const [i, setI] = useState(0), [stage, setStage] = useState<'back' | 'walk' | 'face'>('back'), all = i >= order.length, d = order[Math.min(i, order.length - 1)]!, c = cardOf(d.id)!, big = c.rarity >= 4; useMenuNav(true);
  useEffect(() => { if (all) { ctl.showcase(null); return; } if (stage === 'walk') { const x = setTimeout(() => setStage('face'), c.rarity === 5 ? 3000 : 1900); return () => clearTimeout(x); } }, [stage, all, c.rarity, ctl]);
  useEffect(() => () => ctl.showcase(null), [ctl]);
  const next = () => {
    if (all) return;
    if (stage === 'back') { ctl.sound(big ? 'cheer' : 'confirm'); if (big&&!reducedMotionQuery()?.matches) { ctl.showcase(c.id); setStage('walk'); } else setStage('face'); } else if (stage === 'walk') setStage('face'); else { ctl.showcase(null); setStage('back'); setI(i + 1); }
  };
  if (all) return <main className="opening sum" data-menu><h2>{t('done')}</h2><div className="album">{[...order].reverse().map((x, k) => <div key={k}><CardFace card={cardOf(x.id)!} level={x.level} /><Gain d={x} /></div>)}</div><button className="big" data-primary autoFocus onClick={onDone}><b>{t('close')}</b></button></main>;
  return (
    <main className={`opening r${c.rarity} ${stage}`} data-menu onClick={next}>
      <p className="count">{i + 1} / {order.length}</p>
      {stage === 'back' && <button className={`pack r${c.rarity}`} key={i} data-primary autoFocus aria-label={t('tapOpen')}><i /><span>{t('appName')}</span></button>}
      {stage === 'walk' && <div className="walk"><Stars n={c.rarity} /><strong>{cardText(lang, c.profile, 'name')}</strong></div>}
      {stage === 'face' && <div className="reveal" key={`f${i}`}><CardFace card={c} level={d.level} /><Gain d={d} /></div>}
      <footer>{stage==='back'?<span>{t('tapOpen')}</span>:<button className="opening-next" data-primary autoFocus onClick={e=>{e.stopPropagation();next();}}>{t('next')}</button>}{order.length > 1 && <button onClick={(e) => { e.stopPropagation(); ctl.showcase(null); setI(order.length); }}>{t('skipAll')}</button>}</footer>
    </main>
  );
}
export function Gain({ d }: { d: Drawn }) { const t = useT(); return <em className={d.isNew ? 'gain new' : 'gain'}>{d.isNew ? t('isNew') : d.coins ? t(d.inGems ? 'refundGems' : 'refund', { n: d.coins }) : `${t('levelUp')} ${t('levelN', { n: d.level })}`}</em>; }
