import {useCallback,useEffect,useRef} from 'react';
import {useGame} from '../app/store';
import {HEADER_PRACTICE_PACE,type HeaderAim} from '../core/headerDrill';
import {useCtl,useMenuNav,useT} from './hooks';
import './header-practice.css';
export function HeaderPractice(){
  const t=useT(),ctl=useCtl(),hud=useGame(s=>s.headerHud),lost=useGame(s=>s.graphicsLost),ref=useRef<HTMLElement>(null);
  const back=useCallback(()=>ctl.exitHeaderPractice(),[ctl]);
  useMenuNav(true,back,ref);
  const phase=hud?.phase;
  useEffect(()=>{if(phase==='cross'||phase==='ready'||phase==='result'||phase==='interrupted')ref.current?.querySelector<HTMLButtonElement>('[data-primary]')?.focus();},[phase]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.repeat)return;const aim:HeaderAim|undefined=e.code==='Digit1'?-1:e.code==='Digit2'?0:e.code==='Digit3'?1:undefined;if(aim!==undefined){e.preventDefault();ctl.diveHeader(aim);}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[ctl]);
  if(!hud)return null;
  const ready=hud.phase==='ready'||hud.phase==='result'||hud.phase==='interrupted';
  return <main className="header-practice" data-menu ref={ref}>
    <header><button className="back" onClick={()=>ctl.exitHeaderPractice()}>{t('back')}</button><div><h2>{t('headerT')}</h2><small>{t('headerD')} · {t('gameSpeed')} {Math.round(100*HEADER_PRACTICE_PACE)}%</small></div><strong className="header-score">{t('goals')} {hud.goals}/{hud.attempts}</strong></header>
    <footer><p role="status">{hud.result?t(hud.result==='goal'?'goal':hud.result==='miss'?'miss':'headerNoContact'):hud.phase==='contact'?t('headerContact'):hud.phase==='interrupted'?t('headerInterrupted'):t('headerCue')}</p>
      {ready?<button className="big" data-primary disabled={lost} onClick={()=>ctl.serveHeader()}><b>{t('headerServe')}</b></button>:<div className="header-directions" role="group" aria-label={t('headerCue')} dir="ltr">{([-1,0,1] as const).map((a,i)=><button key={a} data-primary={a===0?true:undefined} disabled={lost||hud.phase!=='cross'} onPointerDown={e=>{if(e.isPrimary&&e.button===0)ctl.diveHeader(a);}} onClick={()=>ctl.diveHeader(a)}>{t(a===-1?'left':a===1?'right':'headerCenter')}<kbd aria-hidden="true">{i+1}</kbd></button>)}</div>}
    </footer>
  </main>;
}
