import {useId,useState} from 'react';
import {useGame} from '../app/store';
import {cardOf} from '../core/cards';
import {RUN_UP_ORDER,TECHNIQUE_ORDER} from '../core/kick';
import type {KickRecord} from '../core/types';
import {cardText} from '../i18n';
import {CourseMap} from './CourseMap';
import {kickKey,runKey} from './Kicks';
import {useT} from './hooks';
import './recent-kick-history.css';

/** Review stored attempts, not simulated replays. No new history or setup is
 * created, and a missing early record field stays missing. */
export function RecentKickHistory({kicks}:{kicks:readonly KickRecord[]}){
  const t=useT(),lang=useGame(s=>s.lang),id=useId();
  const [open,setOpen]=useState(false),[selected,setSelected]=useState<KickRecord|null>(null);
  if(!kicks.length)return null;
  const stored=selected?kicks.indexOf(selected):-1,index=stored<0?kicks.length-1:stored,k=kicks[index]!;
  const pick=(i:number)=>{const next=kicks[i];if(next)setSelected(next);};
  const description=(r:KickRecord,i:number)=>`${t('kickN',{n:i+1})} · ${t(r.outcome)} · ${t(r.difficulty)}`;
  const c=cardOf(k.opponentId),rival=c?.kind===(k.role==='keeper'?'taker':'keeper')?c:null;
  const speed=Number.isFinite(k.speed)&&k.speed>0?Math.round(k.speed*3.6):null;
  const reaction=k.reactionMs!==null&&Number.isFinite(k.reactionMs)&&k.reactionMs>0?Math.round(k.reactionMs):null;
  const result={...k,timingErrorMs:k.releaseGrade!=='none'&&Number.isFinite(k.timingErrorMs)?k.timingErrorMs:null};
  return <section className="recent-kick-history">
    <h3>{t('recent')}</h3>
    <div className="recent" role="list" aria-label={t('recent')}>{kicks.map((r,i)=><i key={i} role="listitem" aria-label={description(r,i)} data-k={r.success?'in':'out'} data-selected={open&&i===index||undefined}/>)}</div>
    <button type="button" className="line recent-kick-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><b>{t('details')} · {t('courseMap')}</b><span aria-hidden="true">{open?'▴':'▾'}</span></button>
    <div id={id} hidden={!open}>{open&&<div className="recent-kick-detail">
      {kicks.length>1&&<div className="recent-kick-nav" role="group" aria-label={t('recent')} dir="ltr">
        <button className="recent-kick-prev" disabled={index===0} aria-label={t('kickN',{n:Math.max(1,index)})} onClick={()=>pick(index-1)}>‹</button>
        <input type="range" min={0} max={kicks.length-1} step={1} value={index} aria-label={t('recent')} aria-valuetext={description(k,index)} onChange={e=>pick(Number(e.currentTarget.value))}/>
        <button className="recent-kick-next" disabled={index===kicks.length-1} aria-label={t('kickN',{n:Math.min(kicks.length,index+2)})} onClick={()=>pick(index+1)}>›</button>
      </div>}
      <div className="recent-kick-outcome" aria-live="polite"><b>{index+1}/{kicks.length}</b><strong>{t(k.outcome)} · {t(k.difficulty)}</strong></div>
      <p className="note">{t(k.mode==='duel'?'online':k.mode)}{k.technique&&TECHNIQUE_ORDER.includes(k.technique)&&<> · {t(kickKey(k.technique))}</>}{k.runUp&&RUN_UP_ORDER.includes(k.runUp)&&<> · {t(runKey(k.runUp))}</>}</p>
      {rival&&<p className="recent-kick-rival note" data-opponent-card={rival.id}>{t('opponent')}: {cardText(lang,rival.profile,'name')}</p>}
      {(speed!==null||reaction!==null)&&<p className="recent-kick-measurements note">{speed!==null&&<span>{t('speed',{n:speed})}</span>}{reaction!==null&&<span>{t('reaction',{n:reaction})}</span>}</p>}
      <CourseMap result={result} role={k.role}/>
    </div>}</div>
  </section>;
}
