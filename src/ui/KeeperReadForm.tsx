import {useMemo,useState} from 'react';
import {useClub} from '../app/club';
import {reportMechanicsScenario} from '../app/practiceScenario';
import {useGame} from '../app/store';
import {DIFFICULTY_ORDER} from '../core/difficulty';
import {keeperReadForm,type ReadVerdict} from '../core/readDrill';
import type {Difficulty} from '../core/types';
import type {Key} from '../i18n';
import {useCtl,useT} from './hooks';
import './form.css';

const LABELS:Record<ReadVerdict,Key>={correct:'readDrillHits',wrong:'readDrillWrong',late:'readDrillLate',noCommit:'readDrillNoCommit'};

/** Reading the body and stopping the ball are independent skills. Track both without
 * changing match scoring or inferring an accepted phase for older records. */
export function KeeperReadForm(){
  const t=useT(),ctl=useCtl(),records=useGame(s=>s.records),preferred=useGame(s=>s.settings.difficulty);
  const byLevel=useMemo(()=>DIFFICULTY_ORDER.map(d=>({d,form:keeperReadForm(records,d)})),[records]);
  const [picked,setPicked]=useState<Difficulty|null>(null);
  const available=byLevel.find(x=>x.form.attempts>0);
  if(!available)return null;
  const active=picked??(byLevel.find(x=>x.d===preferred&&x.form.attempts>0)?.d??available.d);
  const form=byLevel.find(x=>x.d===active)!.form;
  const percent=form.attempts?Math.round(form.correct*100/form.attempts):null;
  return <section className="recent-form keeper-read-form" aria-label={t('readDrillT')}>
    <h3>{t('readDrillT')} · {t('cpu')}</h3>
    <div className="form-levels" role="group" aria-label={t('difficulty')}>{byLevel.map(({d})=><button key={d} aria-pressed={d===active} onClick={()=>setPicked(d)}>{t(d)}</button>)}</div>
    <p className="note">{t('readFormScope')}</p>
    {percent===null?<p className="note">{t('noData')}</p>:<>
      <p className="read-form-rate"><span>{t('readDrillHits')}</span><b data-read-rate>{percent}%</b></p>
      <dl className="read-form-counts">{(Object.keys(LABELS) as ReadVerdict[]).map(k=><div key={k} data-read-count={k}><dt>{t(LABELS[k])}</dt><dd>{form[k]}/{form.attempts}</dd></div>)}</dl>
    </>}
    <button className="line read-form-drill" onClick={()=>{const scenario=reportMechanicsScenario(active,useClub.getState().profile.squad,'read');if(scenario)ctl.startPractice(scenario);}}><b>{t('drill')} · {t('readDrillT')}</b><span>{t(active)} · 75%</span></button>
  </section>;
}
