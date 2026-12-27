import {useState} from 'react';
import {cardOf} from '../core/cards';
import {cardText} from '../i18n';
import {useGame} from '../app/store';
import type {PracticePresets,PracticeSetup} from '../storage/practiceSetup';
import {useT} from './hooks';
import './practice-presets.css';

export function PracticePresetPanel({presets,save,load}:{presets:PracticePresets;save:(slot:0|1|2)=>void;load:(setup:PracticeSetup)=>void}) {
  const t=useT(),lang=useGame(s=>s.lang),[open,setOpen]=useState(false);
  return <section className="practice-presets">
    <button type="button" className="line practice-presets-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}><b>{t('practicePresets')}</b><span>{presets.filter(Boolean).length}/3 {open?'▴':'▾'}</span></button>
    {open&&<ol aria-label={t('practicePresets')}>{([0,1,2] as const).map(i=>{
      const p=presets[i],opponent=p&&cardOf(p.opponents[p.role]);
      const objective=p&&(p.role==='keeper'?t(p.keeperObjective==='bait'?'t10':p.keeperObjective==='read'?'readDrillT':'saves'):t(p.targetZone==='timing'?'releaseReportT':p.targetZone==='tour'?'targetTourT':p.targetZone==='free'?'targetDrillFree':`z${p.targetZone}`));
      return <li key={i} data-preset={i}>
        <div><b>#{i+1} {p?<>{t(p.role)} · {t(p.difficulty)} · {Math.round(p.speed*100)}%{p.length&&!(p.role==='shooter'&&p.targetZone==='tour')?` · ${t('kicks')} ${p.length}`:''}</>:'—'}</b>
          {p&&<small>{objective}{opponent&&` · ${cardText(lang,opponent.profile,'name')}`}</small>}
        </div>
        <button type="button" className="preset-load" aria-label={`${t('presetLoad')} #${i+1}`} disabled={!p} onClick={()=>{if(p)load(p)}}>{t('presetLoad')}</button>
        <button type="button" className="preset-save" aria-label={`${t(p?'presetReplace':'save')} #${i+1}`} onClick={()=>save(i)}>{t(p?'presetReplace':'save')}</button>
      </li>;
    })}</ol>}
  </section>;
}
