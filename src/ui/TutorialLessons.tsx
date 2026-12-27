import {useId} from 'react';
import {nextTutorialLesson} from '../app/tutorialProgress';
import {COURSES} from '../app/scenarios';
import {useGame} from '../app/store';
import {tutorialInstructions} from '../app/tutorialInstructions';
import {useCtl,useT} from './hooks';

export function TutorialLessons(){
  const t=useT(),ctl=useCtl(),device=useGame(s=>s.hud.device),open=useGame(s=>s.tutorialPickerOpen),progress=useGame(s=>s.settings.tutorialProgress),id=useId();
  const next=nextTutorialLesson(progress);
  return <section className="lesson-select">
    <button className="line lesson-select-toggle" aria-expanded={open} aria-controls={id} onClick={()=>useGame.getState().set({tutorialPickerOpen:!open})}><b>{t('tutorialPick')}</b><span aria-label={t('lessonProgress',{n:progress.length,m:COURSES.full.length})}>{progress.length}/{COURSES.full.length} <i aria-hidden="true">{open?'▴':'▾'}</i></span></button>
    {open&&<div id={id}>{next!==null&&<button className="line lesson-next" onClick={()=>ctl.startTutorial('full',next,true)}><b>{t('lessonNext')}</b><span>{t(tutorialInstructions(COURSES.full[next]!,device).title)}</span></button>}<ol className="lesson-list">{COURSES.full.map((step,i)=><li key={step.title}>
      <button data-lesson-step={i} data-complete={progress.includes(step.title)} onClick={()=>ctl.startTutorial('full',i,true)}>
        <b>{i+1}. {t(tutorialInstructions(step,device).title)}</b>
        <small>{t(step.view)} · {step.human===null?t('tutorialDemo'):`${t('gameSpeed')} ${Math.round(step.scale*100)}%`}</small>
        {progress.includes(step.title)&&<span className="lesson-complete">✓ {t('lessonComplete')}</span>}
      </button></li>)}</ol></div>}
  </section>;
}
