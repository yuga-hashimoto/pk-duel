import { useMemo } from 'react';
import { rivalForm } from '../core/recentForm';
import type { Difficulty } from '../core/types';
import { useGame } from '../app/store';
import type { Card } from '../core/cards';
import { TECHNIQUE_ORDER } from '../core/kick';
import { FORMS } from '../core/motion/forms';
import type { Strategy } from '../core/roster';
import { tendencies, type Tendency } from '../core/scouting';
import { cardText, type Key } from '../i18n';
import { useT } from './hooks';
import { formKey, kickKey, runKey } from './Kicks';
import './opponent-scout.css';

const STRATEGIES = ['early', 'read', 'late', 'hold'] as const satisfies readonly Strategy[];
const STRATEGY_KEYS: Readonly<Record<Strategy, Key>> = {early:'scoutEarly',read:'scoutRead',late:'scoutLate',hold:'scoutHold'};

function Mix<K extends string>({ label, rows, name }: { label?: string; rows: readonly Tendency<K>[]; name: (key: K) => string }) {
  return <div className="scout-mix">{label && <h4>{label}</h4>}<ul>{rows.map(({key,fraction}) => {
    const percent = Math.round(fraction*100);
    return <li key={key}><span>{name(key)}</span><i aria-hidden="true"><u style={{width:`${fraction*100}%`}} /></i><strong>{percent}%</strong></li>;
  })}</ul></div>;
}

function RivalHistory({card,difficulty}:{card:Card;difficulty:Difficulty}) {
  const t=useT(),records=useGame(s=>s.records),role=card.kind==='taker'?'keeper':'shooter';
  const form=useMemo(()=>rivalForm(records,card.id,role,difficulty),[records,card.id,role,difficulty]);
  const rate=form.attempts?Math.round(form.success/form.attempts*100):null;
  return <section className="rival-history" aria-label={`${t('stats')} · ${t('cpu')} · ${t(difficulty)}`}>
    <h4>{t('stats')} · {t('cpu')} · {t(difficulty)}</h4>
    {rate===null?<p>{t('noData')}</p>:<>
      <div><span>{t('formLatest')} · {t(role==='keeper'?'saves':'goals')}</span><b>{form.success}/{form.attempts}</b><strong>{rate}%</strong></div>
      <i aria-hidden="true"><u style={{width:`${rate}%`}}/></i>
      {role==='keeper'&&<small>{t('formScope')}</small>}
    </>}
  </section>;
}

/** The CPU's own base weights; not card attributes or a prediction of the next shot. */
export function OpponentScout({ card,difficulty,onPractice }: { card: Card;difficulty?:Difficulty;onPractice?: (()=>void)|undefined }) {
  const t = useT(), lang = useGame(s => s.lang);
  return <aside className="opponent-scout" data-opponent-id={card.id} aria-label={`${t('scouting')} · ${cardText(lang,card.profile,'name')}`}>
    <h4>{t('scouting')} · {cardText(lang,card.profile,'name')}</h4>
    <p>{cardText(lang,card.profile,'hint')}</p>
    {card.kind === 'taker' ? <>
      <p className="scout-foot">{t('foot')} <strong>{t(card.profile.foot)}</strong></p>
      <p className="scout-foot">{t('form')} <strong>{t(formKey(card.profile.form))}</strong></p>
      <p className="scout-foot">{t('runUpT')} <strong>{t(runKey(FORMS[card.profile.form].runUp))}</strong></p>
      <div className="scout-charts"><Mix label={t('kicksT')} rows={tendencies(TECHNIQUE_ORDER,card.profile.kicks)} name={k=>t(kickKey(k))} /></div>
    </> : <Mix rows={tendencies(STRATEGIES,card.profile.strategy)} name={s=>t(STRATEGY_KEYS[s])} />}
    <small>{t('scoutBase')}</small>{difficulty&&<RivalHistory card={card} difficulty={difficulty}/>}
    {onPractice&&<button className="line scout-practice" onClick={onPractice}><span>{t('scoutPractice')}</span><small>{t('gameSpeed')} · 75%</small></button>}
  </aside>;
}
