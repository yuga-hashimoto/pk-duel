import { useLayoutEffect,useRef,useState } from 'react';
import { decisionReview,feintReview } from '../core/decisionReview';
import type { KickResult,Role } from '../core/types';
import { useCtl,useT } from './hooks';
import './decision-review.css';

export const decisionBodyLimit=(top:number,controlsTop:number):number=>Math.max(120,Math.floor(controlsTop-top-8));

const ms=(at:number|null)=>at===null?'—':`${Math.round(at*1000)>0?'+':''}${Math.round(at*1000)}ms`;

/** Only after a recorded practice kick. The AI's actual committed time enables a precise review jump. */
export function DecisionReviewPanel({result,role,canSeek,seek}:{result:KickResult;role:Role;canSeek:(t:number|null)=>boolean;seek:(t:number)=>void}) {
  const t=useT(),[open,setOpen]=useState(false),review=decisionReview(result,role),bodyRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const body=bodyRef.current,controls=body?.closest('.hud')?.querySelector<HTMLElement>('.drill-controls');
    if(!open||!body||!controls)return;
    const fit=()=>body.style.setProperty('--decision-body-limit',`${decisionBodyLimit(body.getBoundingClientRect().top,controls.getBoundingClientRect().top)}px`);
    fit();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;
    observer?.observe(controls);window.addEventListener('resize',fit);
    return()=>{observer?.disconnect();window.removeEventListener('resize',fit);};
  },[open]);
  if(!review)return null;
  const {opponentAt,ownAt,observedAt,reactionMs,offsetMs}=review;
  const cpuAvailable=canSeek(opponentAt),ownAvailable=canSeek(ownAt),feint=role==='keeper'?feintReview(result):null;
  const feintAvailable=feint!==null&&canSeek(feint.firstAt);
  const observationAvailable=observedAt!==null&&canSeek(observedAt);
  const toggle=()=>{setOpen(!open);if(!open&&cpuAvailable)seek(opponentAt);};
  return <aside className="decision-review" data-expanded={open} data-menu onPointerDown={e=>e.stopPropagation()}>
    <button className="decision-toggle" aria-expanded={open} onClick={toggle}>{t('rvDecisionReview')}</button>
    {open&&<div className="decision-body" ref={bodyRef}>
      <p>{t('rvClock')}</p>
      <div className="decision-jumps">
        <button disabled={!cpuAvailable} onClick={()=>seek(opponentAt)}><span>{t('rvCpuDecision')}</span><strong>{ms(opponentAt)}</strong></button>
        <button disabled={!ownAvailable} onClick={()=>{if(ownAt!==null)seek(ownAt);}}><span>{t('rvOwnDecision')}</span><strong>{ownAt===null?t('rvNoInput'):ms(ownAt)}</strong></button>
      </div>
      {feint&&<div className="decision-feint-panel"><button className="decision-feint" disabled={!feintAvailable} onClick={()=>seek(feint.firstAt)}>
        <span>{t('rvFeintFirst')} · {t('feints')} {feint.count}</span><strong>{ms(feint.firstAt)}</strong></button>
        {feint.strategy&&<p className="decision-feint-strategy">{t('rvCpuDecision')}: {t(feint.strategy==='baited'?'rvFeintBaited':feint.strategy==='punish'?'rvFeintPunish':'rvFeintPlan')}</p>}
      </div>}
      {offsetMs!==null&&<p className="decision-offset">{t(offsetMs<0?'rvEarlier':offsetMs>0?'rvLater':'rvSame',offsetMs===0?undefined:{n:Math.abs(offsetMs)})}</p>}
      {observedAt!==null&&reactionMs!==null&&<button className="decision-observed" disabled={!observationAvailable} onClick={()=>seek(observedAt)}>{t('rvObservation',{at:ms(observedAt),n:reactionMs})}</button>}
      {(!cpuAvailable||(ownAt!==null&&!ownAvailable)||(feint!==null&&!feintAvailable)||(observedAt!==null&&!observationAvailable))&&<p>{t('rvOutside')}</p>}
    </div>}
  </aside>;
}

export function ReplayDecisionReview({result,role}:{result:KickResult;role:Role}) {
  const ctl=useCtl();
  return <DecisionReviewPanel result={result} role={role} canSeek={v=>ctl.practiceCanSeek(v)} seek={v=>ctl.practiceSeek(v)}/>;
}
