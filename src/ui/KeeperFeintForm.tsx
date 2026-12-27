import {BAIT_TRAINING_PATCH} from '../core/baitDrill';
import {useMemo,useState} from 'react';
import {useGame} from '../app/store';
import {DIFFICULTY_ORDER} from '../core/difficulty';
import {keeperFeintForm} from '../core/keeperFeintForm';
import type {Difficulty} from '../core/types';
import type {Key} from '../i18n';
import {useCtl,useT} from './hooks';
import './form.css';

const strategies={baited:'rvFeintBaited',punish:'rvFeintPunish',plan:'rvFeintPlan',unknown:'unknown'} as const satisfies Record<string,Key>;

/** Actual CPU decisions after accepted keeper fakes. Not a causal save-rate comparison. */
export function KeeperFeintForm(){
  const t=useT(),ctl=useCtl(),records=useGame(s=>s.records),preferred=useGame(s=>s.settings.difficulty);
  const byLevel=useMemo(()=>DIFFICULTY_ORDER.map(d=>({d,form:keeperFeintForm(records,d)})),[records]);
  const [picked,setPicked]=useState<Difficulty|null>(null),available=byLevel.find(x=>x.form.attempts>0);
  if(!available)return null;
  const active=picked??(byLevel.find(x=>x.d===preferred&&x.form.attempts>0)?.d??available.d);
  const form=byLevel.find(x=>x.d===active)!.form;
  return <section className="recent-form keeper-feint-form" aria-label={`${t('feints')} · ${t('cpu')}`}>
    <h3>{t('feints')} · {t('cpu')}</h3>
    <div className="form-levels" role="group" aria-label={t('difficulty')}>{byLevel.map(({d})=><button key={d} aria-pressed={d===active} onClick={()=>setPicked(d)}>{t(d)}</button>)}</div>
    <p className="note">{t('feintFormScope')}</p>
    {form.attempts===0?<p className="note">{t('noData')}</p>:<>
      <p className="read-form-rate"><span>{t('feints')}</span><b data-feint-used>{form.used}/{form.attempts}</b></p>
      {form.used>0&&<dl className="read-form-counts">{(Object.keys(strategies) as (keyof typeof strategies)[]).map(k=><div key={k} data-feint-strategy={k}><dt>{t(strategies[k])}</dt><dd>{form[k]}/{form.used}</dd></div>)}</dl>}
    </>}
    <button className="line read-form-drill bait-form-drill" onClick={()=>ctl.startPractice({human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:active,patch:{...BAIT_TRAINING_PATCH,feintRate:0},scale:.75,marks:'shooter',gaze:false,baitDrill:true,returnToStats:true})}><b>{t('drill')} · {t('t10')}</b><span>{t(active)} · 75%</span><small>{t('baitDrillD')}</small></button>
  </section>;
}
