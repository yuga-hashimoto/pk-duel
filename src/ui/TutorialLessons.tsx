import {useId,useState} from 'react';
import {COURSES} from '../app/scenarios';
import {useGame} from '../app/store';
import {tutorialInstructions} from '../app/tutorialInstructions';
import {useCtl,useT} from './hooks';

export function TutorialLessons(){
  const t=useT(),ctl=useCtl(),device=useGame(s=>s.hud.device),[open,setOpen]=useState(false),id=useId();
  return <section className="lesson-select">
    <button className="line lesson-select-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><b>{t('tutorialPick')}</b><span aria-hidden="true">{open?'▴':'▾'}</span></button>
    {open&&<ol className="lesson-list" id={id}>{COURSES.full.map((step,i)=><li key={step.title}>
      <button data-lesson-step={i} onClick={()=>ctl.startTutorial('full',i)}>
        <b>{i+1}. {t(tutorialInstructions(step,device).title)}</b>
        <small>{t(step.view)} · {step.human===null?t('tutorialDemo'):`${t('gameSpeed')} ${Math.round(step.scale*100)}%`}</small>
      </button></li>)}</ol>}
  </section>;
}
