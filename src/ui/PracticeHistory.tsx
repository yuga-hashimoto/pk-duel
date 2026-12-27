import {useMemo,useState} from 'react';
import {practiceHistory,repeatPracticeRecord,type PracticeRecordDetails} from '../app/practiceRecord';
import {useGame} from '../app/store';
import {useClub} from '../app/club';
import {cardOf} from '../core/cards';
import type {Difficulty,Role} from '../core/types';
import {DIFFICULTY_ORDER} from '../core/difficulty';
import {cardText,type Key} from '../i18n';
import {kickKey,runKey} from './Kicks';
import {useCtl,useT} from './hooks';
import './practice-history.css';

const PAGE=4;
/** Local personal records are deliberately separate from competitive match statistics. */
export function PracticeHistory({role}:{role:Role}){
  const t=useT(),ctl=useCtl(),records=useGame(s=>s.settings.practiceRecords),lang=useGame(s=>s.lang);
  const foot=useGame(s=>s.settings.foot),aid=useGame(s=>s.settings.aid),squad=useClub(s=>s.profile.squad);
  const [limit,setLimit]=useState(PAGE),history=useMemo(()=>practiceHistory(records,role),[records,role]);
  const [level,setLevel]=useState<Difficulty|'all'>('all'),[pace,setPace]=useState<PracticeRecordDetails['speed']|'all'>('all');
  const filtered=useMemo(()=>history.filter(r=>(level==='all'||r.difficulty===level)&&(pace==='all'||r.speed===pace)),[history,level,pace]);
  const active=Number(level!=='all')+Number(pace!=='all');
  if(!history.length)return null;
  const name=(id:string)=>{const card=cardOf(id);return card?cardText(lang,card.profile,'name'):t('unknown');};
  const objective=(r:PracticeRecordDetails):Key=>r.role==='keeper'?(r.objective==='bait'?'t10':r.objective===true?'readDrillT':'saves'):r.objective==='timing'?'releaseReportT':r.objective==='tour'?'targetTourT':typeof r.objective==='number'?`z${r.objective}` as Key:'targetDrillFree';
  const repeat=(r:PracticeRecordDetails)=>{
    const s=useGame.getState().settings;
    const scenario=repeatPracticeRecord(r,{squad:useClub.getState().profile.squad,foot:s.foot,aid:s.aid});
    if(scenario)ctl.startPractice({...scenario,returnToStats:true});
  };
  return <section className="practice-history" aria-label={t('practiceHistoryT')}>
    <header><h3>{t('practiceHistoryT')}</h3><b aria-live="polite">{active?`${filtered.length}/${history.length}`:history.length}</b></header>
    <p className="note">{t('practiceHistoryD')}</p>
    <details className="practice-history-filters">
      <summary>{t('albumRefine')}{active>0?` (${active})`:''}</summary>
      <div role="group" aria-label={t('difficulty')} data-history-filter="difficulty">
        <small>{t('difficulty')}</small><div>{(['all',...DIFFICULTY_ORDER] as const).map(d=><button key={d} aria-pressed={d===level} onClick={()=>{setLevel(d);setLimit(PAGE)}}>{t(d==='all'?'skipAll':d)}</button>)}</div>
      </div>
      <div role="group" aria-label={t('gameSpeed')} data-history-filter="pace">
        <small>{t('gameSpeed')}</small><div>{(['all',.5,.75,1] as const).map(v=><button key={v} aria-pressed={v===pace} onClick={()=>{setPace(v);setLimit(PAGE)}}>{v==='all'?t('skipAll'):`${Math.round(v*100)}%`}</button>)}</div>
      </div>
      {active>0&&<button className="practice-history-reset" onClick={()=>{setLevel('all');setPace('all');setLimit(PAGE)}}>{t('albumReset')}</button>}
    </details>
    <ul>{filtered.slice(0,limit).map(r=>{
      const compatible=!!repeatPracticeRecord(r,{squad,foot,aid}),own=r.role==='shooter'?r.shooter:r.keeper,rival=r.role==='shooter'?r.keeper:r.shooter;
      return <li key={r.key} className="practice-history-row">
        <div className="practice-history-top"><h4>{t(objective(r))} · {t(r.difficulty)} · {Math.round(r.speed*100)}%</h4>
          <strong>{t(r.objective==='tour'?'tourPersonalBest':'practicePersonalBest',{n:r.best})}</strong></div>
        <p className="practice-history-players">{t('you')}: {name(own)} · {t('opponent')}: {name(rival)}</p>
        <p className="practice-history-conditions">{t('marks')} {t(r.marks?'on':'off')} · {t('feints')} {t(r.feints===null?'auto':r.feints?'on':'off')} · {t('foot')} {t(r.foot)} · {t('aid')} {t(r.aid)}
          {r.technique&&<> · {t('kicksT')} {t(kickKey(r.technique))}</>}{r.runUp&&<> · {t('runUpT')} {t(runKey(r.runUp))}</>}</p>
        <button onClick={()=>repeat(r)} disabled={!compatible}>{t('practiceHistoryRetry')}</button>
        {!compatible&&<small className="note">{t('practiceHistoryChanged')}</small>}
      </li>;
    })}</ul>
    {filtered.length>limit&&<button className="more" onClick={()=>setLimit(n=>n+PAGE)}>{t('practiceHistoryMore')}</button>}
  </section>;
}
