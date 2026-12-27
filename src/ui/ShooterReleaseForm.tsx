import {useMemo,useState} from 'react';
import {useClub} from '../app/club';
import {reportMechanicsScenario} from '../app/practiceScenario';
import {useGame} from '../app/store';
import {DIFFICULTY_ORDER} from '../core/difficulty';
import {RELEASE_GRADES,type ReleaseGrade} from '../core/releaseReport';
import {shooterReleaseForm} from '../core/shooterReleaseForm';
import type {Difficulty} from '../core/types';
import type {Key} from '../i18n';
import {useCtl,useT} from './hooks';
import './form.css';

const LABELS:Record<ReleaseGrade,Key>={early:'early',within:'releaseWithin',late:'releasePenalty',none:'releaseNoInput'};

/** A goal may follow a late release and a clean release may be saved.
 * Use the recorded verdict, never infer a penalty from the result. */
export function ShooterReleaseForm(){
  const t=useT(),ctl=useCtl(),records=useGame(s=>s.records),preferred=useGame(s=>s.settings.difficulty);
  const byLevel=useMemo(()=>DIFFICULTY_ORDER.map(d=>({d,form:shooterReleaseForm(records,d)})),[records]);
  const [picked,setPicked]=useState<Difficulty|null>(null);
  const available=byLevel.find(x=>x.form.attempts>0);
  if(!available)return null;
  const active=picked??(byLevel.find(x=>x.d===preferred&&x.form.attempts>0)?.d??available.d);
  const form=byLevel.find(x=>x.d===active)!.form;
  const percent=form.attempts?Math.round(form.within.attempts*100/form.attempts):null;
  return <section className="recent-form shooter-release-form" aria-label={t('releaseReportT')}>
    <h3>{t('releaseReportT')} · {t('cpu')}</h3>
    <div className="form-levels" role="group" aria-label={t('difficulty')}>{byLevel.map(({d})=><button key={d} aria-pressed={d===active} onClick={()=>setPicked(d)}>{t(d)}</button>)}</div>
    <p className="note">{t('releaseFormScope')}</p>
    {percent===null?<p className="note">{t('noData')}</p>:<>
      <p className="read-form-rate"><span>{t('releaseWithin')}</span><b data-release-rate>{percent}%</b></p>
      <dl className="read-form-counts">{RELEASE_GRADES.map(k=><div key={k} data-release-count={k}><dt>{t(LABELS[k])}</dt><dd>{form[k].attempts}/{form.attempts}</dd><small>{t('goals')} {form[k].attempts?`${form[k].goals}/${form[k].attempts}`:'–'}</small></div>)}</dl>
    </>}
    <button className="line release-form-drill" onClick={()=>{const scenario=reportMechanicsScenario(active,useClub.getState().profile.squad,'release');if(scenario)ctl.startPractice(scenario);}}><b>{t('drill')} · {t('releaseReportT')}</b><span>{t(active)} · 75%</span></button>
  </section>;
}
