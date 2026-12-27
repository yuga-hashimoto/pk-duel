import {useState} from 'react';
import {cardOf} from '../core/cards';
import {cardText} from '../i18n';
import {useGame} from '../app/store';
import {useClub} from '../app/club';
import {lastPracticeScenario,practiceSetupObjectiveKey} from '../app/practiceScenario';
import {RANDOM_PRACTICE_OPPONENT,type PracticePresets,type PracticeSetup} from '../storage/practiceSetup';
import {useCtl,useT} from './hooks';
import './practice-presets.css';

export function PracticePresetPanel({presets,save,load}:{presets:PracticePresets;save:(slot:0|1|2)=>void;load:(setup:PracticeSetup)=>void}) {
  const t=useT(),lang=useGame(s=>s.lang),[open,setOpen]=useState(false);
  return <section className="practice-presets">
    <button type="button" className="line practice-presets-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}><b>{t('practicePresets')}</b><span>{presets.filter(Boolean).length}/3 {open?'▴':'▾'}</span></button>
    {open&&<ol aria-label={t('practicePresets')}>{([0,1,2] as const).map(i=>{
      const p=presets[i],opponent=p&&cardOf(p.opponents[p.role]);
      const objective=p&&t(practiceSetupObjectiveKey(p));
      return <li key={i} data-preset={i}>
        <div><b>#{i+1} {p?<>{t(p.role)} · {t(p.difficulty)} · {Math.round(p.speed*100)}%{p.length&&!(p.role==='shooter'&&p.targetZone==='tour')?` · ${t('kicks')} ${p.length}`:''}</>:'—'}</b>
          {p&&<small>{objective}{p.role==='keeper'&&p.runUp==='mixed'?` · ${t('runUpMixed')}`:''}{p.opponents[p.role]===RANDOM_PRACTICE_OPPONENT?` · ${t('random')}`:opponent&&` · ${cardText(lang,opponent.profile,'name')}`}</small>}
        </div>
        <button type="button" className="preset-load" aria-label={`${t('presetLoad')} #${i+1}`} disabled={!p} onClick={()=>{if(p)load(p)}}>{t('presetLoad')}</button>
        <button type="button" className="preset-save" aria-label={`${t(p?'presetReplace':'save')} #${i+1}`} onClick={()=>save(i)}>{t(p?'presetReplace':'save')}</button>
      </li>;
    })}</ol>}
  </section>;
}

/** Start a deliberately saved drill without re-opening or modifying the editor. */
export function PracticePresetQuickEntry(){
  const t=useT(),ctl=useCtl(),lang=useGame(s=>s.lang),presets=useGame(s=>s.settings.practicePresets),squad=useClub(s=>s.profile.squad),[open,setOpen]=useState(false);
  const count=presets.filter(Boolean).length;
  if(!count)return null;
  const start=(p:PracticeSetup)=>{
    // Recheck at the actual click; a squad change cannot substitute another rival.
    const scenario=lastPracticeScenario(true,p,useClub.getState().profile.squad);
    if(!scenario)return;
    ctl.saveSettings({practice:p,practiceStarted:true});
    ctl.startPractice(scenario);
  };
  return <section className="practice-presets preset-quick">
    <button className="line preset-quick-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><b>{t('practicePresets')}</b><span>{count}/3 {open?'▴':'▾'}</span></button>
    {open&&<ol aria-label={t('practicePresets')}>{presets.flatMap((p,i)=>{
      if(!p)return [];
      const rival=cardOf(p.opponents[p.role]),scenario=lastPracticeScenario(true,p,squad);
      return [<li key={i} data-quick-preset={i}>
        <div><b>#{i+1} · {t(p.role)} · {t(p.difficulty)} · {Math.round(p.speed*100)}%{scenario?.limit?` · ${t('kicks')} ${scenario.limit}`:''}</b>
          <small>{t(practiceSetupObjectiveKey(p))}{p.role==='keeper'&&p.runUp==='mixed'?` · ${t('runUpMixed')}`:''}{p.opponents[p.role]===RANDOM_PRACTICE_OPPONENT?` · ${t('random')}`:rival&&` · ${cardText(lang,rival.profile,'name')}`}</small>
          {!scenario&&<small>{t('inTeam')}</small>}
        </div>
        <button className="preset-quick-start" disabled={!scenario} aria-label={`${t('start')} #${i+1}`} onClick={()=>start(p)}>{t('start')}</button>
      </li>];
    })}</ol>}
  </section>;
}
