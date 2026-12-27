import { useMemo, useState } from 'react';
import { useGame } from '../app/store';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { recentForm, suggestDifficulty, type FormWindow } from '../core/recentForm';
import type { Difficulty, Role } from '../core/types';
import { useT } from './hooks';
import './form.css';

function Column({ label, window }: { label: string; window: FormWindow | null }) {
  const percent = window?.attempts ? Math.round(window.success * 100 / window.attempts) : null;
  return <div className="form-col"><span>{label}</span><b>{percent === null ? '–' : `${percent}%`}</b>
    <i aria-hidden="true"><u style={{ height: `${percent ?? 0}%` }} /></i>
    <small>{window?.attempts ? `${window.success}/${window.attempts}` : '–'}</small></div>;
}

/** An equal-window comparison at one difficulty, not a claim of statistical significance. */
export function FormReport({ role,onTry }: { role: Role;onTry?: (difficulty:Difficulty)=>void }) {
  const t = useT(), all = useGame(s => s.records), preferred = useGame(s => s.settings.difficulty);
  const byLevel = useMemo(() => DIFFICULTY_ORDER.map(d => ({ d, form: recentForm(all, role, d) })), [all, role]);
  const [picked, setPicked] = useState<Difficulty | null>(null);
  const available=byLevel.find(x=>x.form.sample>0);
  if(!available)return null;
  const active = picked ?? (byLevel.find(x => x.d === preferred && x.form.sample > 0)?.d
    ?? [...all].reverse().find(k => k.role === role && DIFFICULTY_ORDER.includes(k.difficulty) && (k.mode === role || k.mode === 'shootout') && (role === 'shooter' || k.outcome === 'goal' || k.outcome === 'saved'))?.difficulty ?? available.d);
  const form = byLevel.find(x => x.d === active)?.form ?? available.form;
  const delta = form.previous ? (form.latest.success - form.previous.success) * 10 : null;
  const advice=suggestDifficulty(role,active,form);
  return <section className="recent-form" aria-label={`${t('recent')} · ${t('cpu')}`}>
    <h3>{t('recent')} · {t('cpu')}</h3>
    <div className="form-levels" role="group" aria-label={t('difficulty')}>{byLevel.map(({d}) => <button key={d} aria-pressed={d === active} onClick={() => setPicked(d)}>{t(d)}</button>)}</div>
    {role === 'keeper' && <p className="note">{t('formScope')}</p>}
    <div className="form-chart" aria-label={t('rate')}>
      <Column label={t('formPrior')} window={form.previous} />
      <Column label={t('formLatest')} window={form.latest} />
    </div>
    {delta === null ? <p className="note">{t('formCompare', { n: form.sample })}</p> : <p className="form-delta" data-change={Math.sign(delta)} aria-label={`${t('formPrior')} → ${t('formLatest')}`}>{form.previous!.success * 10}% → {form.latest.success * 10}%</p>}
    {advice&&onTry&&<div className="form-advice"><p className="note">{t(advice.direction==='up'?'formAdviceUp':'formAdviceDown')}</p><button className="line form-difficulty-try" onClick={()=>onTry(advice.difficulty)}><b>{t('formTryLevel',{d:t(advice.difficulty)})}</b></button></div>}

  </section>;
}
