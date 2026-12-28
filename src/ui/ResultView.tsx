import type { CSSProperties, ReactNode } from 'react';
import { useT } from './hooks';
import {useGame,type ReviewedKick} from '../app/store';
import {cardOf,type Card} from '../core/cards';
import {cardText} from '../i18n';
import {portrait} from './Card';
import { scoreMarkKey, type ScoreMetric } from './scoreSemantics';

/** Han, kana and Hangul are a whole letter wide; the rest of the alphabets about .62 of it in the condensed face. */
const widthOf = (s: string) => [...s].reduce((w, c) => w + (/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(c) ? 1 : 0.62), 0);
/** The outcome across the whole width, on one line in every language. A win or a defeat is WIN or LOSE in all of them. */
export const Headline = ({ text }: { text: string }) => <div className="res-title"><h2 style={{ '--w': widthOf(text) } as CSSProperties}>{text}</h2></div>;

/** Every kick of one side, five to a row. */
export function KickRow({ kicks, metric = 'goals' }: { kicks: readonly boolean[]; metric?: ScoreMetric }) {
  const t = useT();
  return kicks.length ? <ol className="res-kicks" aria-label={`${t(metric)}: ${kicks.filter(Boolean).length}/${kicks.length}`}>{kicks.map((success, i) => <li key={i} aria-label={`${t('kickN', {n:i+1})}: ${t(scoreMarkKey(metric,success))}`} data-goal={success} />)}</ol> : null;
}

export interface Side { name: string; face: ReactNode; kicks: readonly boolean[]; ai?:boolean }
/** The two of them with the score in between: you on the left, as during the match. */
export function Board({ sides }: { sides: readonly [Side, Side] }) {
  const [a, b] = sides.map((s) => s.kicks.filter(Boolean).length) as [number, number];
  const side = (s: Side, lead: boolean) => <div className="res-side" data-lead={lead || undefined}>{s.face}<b>{s.name}{s.ai&&<small className="result-ai"> AI</small>}</b><KickRow kicks={s.kicks} /></div>;
  return <div className="res-board faceoff">{side(sides[0], a > b)}<p className="tally"><b data-lead={a > b || undefined}>{a}</b><i>–</i><b data-lead={b > a || undefined}>{b}</b></p>{side(sides[1], b > a)}</div>;
}

/** Representative opponents from the actual completed kicks, never a
 * fabricated AI team or a card from another match. A missing role is omitted. */
export function OfflineRivalFaces({kicks}:{kicks:readonly ReviewedKick[]}){
  const t=useT(),lang=useGame(s=>s.lang);
  const faced=(role:'shooter'|'keeper')=>{
    for(const k of kicks){
      const c=k.role===role?cardOf(k.opponentId):undefined;
      if(c&&c.kind===(role==='shooter'?'keeper':'taker'))return c;
    }
  };
  const cards=[faced('keeper'),faced('shooter')].filter((c):c is Card=>!!c);
  if(!cards.length)return <span className="res-cpu" aria-hidden>AI</span>;
  return <span className="res-rivals" data-pair={cards.length===2||undefined} role="group" aria-label={t('opponent')}>
    {cards.map(c=>{
      const role=c.kind==='keeper'?'keeper':'shooter',name=cardText(lang,c.profile,'name'),label=`${t(role)} · ${name}`;
      return <img key={c.id} className="avatar" data-opponent-card={c.id} data-role={role} src={portrait(c.id)} alt={label} title={label} draggable={false}/>;
    })}
  </span>;
}
