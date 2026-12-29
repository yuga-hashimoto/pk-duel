import {useId,useMemo,useRef,useState} from 'react';
import {useClub} from '../app/club';
import {suggestSquad} from '../app/squadSuggestion';
import {cardOf} from '../core/cards';
import {cardText} from '../i18n';
import {useGame} from '../app/store';
import {useCtl,useT} from './hooks';
import './squad-suggestion.css';

/** A reversible preview, never an automatic account/squad update. */
export function SquadSuggestion(){
  const t=useT(),ctl=useCtl(),profile=useClub(s=>s.profile),lang=useGame(s=>s.lang),id=useId(),toggleRef=useRef<HTMLButtonElement>(null),root=useRef<HTMLDivElement>(null),[opened,setOpened]=useState<string|null>(null);
  const plan=useMemo(()=>suggestSquad(profile.squad,profile.owned),[profile.squad,profile.owned]);
  if(!plan)return null;
  const signature=JSON.stringify([profile.id,profile.squad,plan]),expanded=opened===signature;
  const name=(c:string)=>cardText(lang,cardOf(c)!.profile,'name');
  const apply=()=>{
    // The displayed plan belongs to the current account, roster and levels.
    // A late refresh may replace them before the confirmation event arrives.
    const actual=useClub.getState().profile,next=suggestSquad(actual.squad,actual.owned);
    if(next&&JSON.stringify([actual.id,actual.squad,next])===signature){
      root.current?.parentElement?.querySelector<HTMLButtonElement>('.squad button')?.focus();
      void ctl.club.squad(next.squad);
    }else toggleRef.current?.focus();
    setOpened(null);
  };
  return <div className="squad-suggestion" ref={root}>
    <button type="button" className="line squad-suggest-toggle" ref={toggleRef} aria-expanded={expanded} aria-controls={id} onClick={()=>setOpened(expanded?null:signature)}>
      <b>{t('auto')} · {t('strength')}</b><span dir="ltr">{plan.before} → {plan.after} {expanded?'▴':'▾'}</span>
    </button>
    {expanded&&<div id={id} className="squad-suggest-plan">
      <ul>{plan.changes.map(change=><li key={change.slot}>
        <b className="squad-suggest-slot" dir="ltr">{change.slot<0?'GK':`#${change.slot+1}`}</b>
        <div><span>{name(change.from)}</span><span aria-hidden="true"> → </span><strong>{name(change.to)}</strong></div>
        <small dir="ltr">{change.before} → {change.after}</small>
      </li>)}</ul>
      <div className="squad-suggest-actions"><button type="button" className="line" onClick={()=>{setOpened(null);toggleRef.current?.focus();}}><b>{t('cancel')}</b></button><button type="button" className="big squad-suggest-apply" onClick={apply}><b>{t('putIn')}</b></button></div>
    </div>}
  </div>;
}
