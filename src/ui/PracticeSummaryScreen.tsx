import {useGame} from '../app/store';
import {commonPracticeFailure} from '../app/practiceProgress';
import {practiceObjectiveKey} from '../app/practiceSummary';
import {cardOf} from '../core/cards';
import {TARGET_TOUR_ORDER,targetTourCompleted} from '../core/targetTour';
import {cardText,reasonText} from '../i18n';
import {useCtl,useT} from './hooks';
import {Panel} from './Menus';
import './practice-summary.css';

export function PracticeSummaryScreen(){
  const persistent=useGame(s=>s.persistent);
  const t=useT(),ctl=useCtl(),summary=useGame(s=>s.practiceSummary),lang=useGame(s=>s.lang);
  if(!summary)return null;
  const {scenario:s,progress:p,tour,byPace,recentResults}=summary,opponent=cardOf(s.view==='shooter'?s.keeper:s.shooter);
  const back=()=>{if(s.returnToResult&&ctl.canReturnToResult){ctl.returnToResult();return;}useGame.getState().set({screen:s.trialCard?'team':s.returnToSetup?'setup':s.returnToStats?'stats':'solo',...(s.returnToStats?{statsRole:s.view}:{}),practiceSummary:null});}
  const rate=Math.round(100*p.successes/p.attempts),focus=commonPracticeFailure(recentResults);
  const backText=s.returnToResult&&ctl.canReturnToResult?`${t('back')} · ${t('finished')}`:s.trialCard?`${t('back')} · ${t('cards')}`:s.returnToStats?`${t('back')} · ${t('stats')}`:t(s.returnToSetup?'scoutReturn':'practice');
  return <Panel title={t('practiceSummaryT')} onBack={back} foot={<button className="big practice-summary-repeat" data-primary onClick={()=>summary.reference?ctl.startPractice(s,null,summary.reference):ctl.startPractice(s)}><b>{t('again')}</b></button>}>
    <section className="practice-summary">
      {!persistent&&<p className="warn persistence-warning" role="alert">{t('notSaved')}</p>}
      <h3>{t(s.view)} · {t(s.difficulty)}</h3>
      {s.trialCard&&<p className="note trial-card-label">{t('cardTrial')} · {cardText(lang,cardOf(s.trialCard.id)!.profile,'name')} · {t('levelN',{n:s.trialCard.level})}</p>}
      <p className="note">{opponent&&<>{t('opponent')}: {cardText(lang,opponent.profile,'name')} · </>}{t('gameSpeed')} {Math.round(s.scale*100)}%</p>
      <div className="practice-summary-score">
        <span>{t(practiceObjectiveKey(s))}</span><b>{p.successes}/{p.attempts}</b><strong>{rate}%</strong>
      </div>
      {summary.previous&&<p className="res-rematch-comparison practice-set-comparison">{t('rematchPrevious',{n:summary.previous.successes,m:summary.previous.attempts})} → {p.successes}/{p.attempts}</p>}
      <dl className="stats">
        <div className="stat"><dt>{t('kicks')}</dt><dd>{p.attempts}{s.limit&&!tour?`/${s.limit}`:''}</dd></div>
        <div className="stat"><dt>{t('best')}</dt><dd>{p.best}</dd></div>
      </dl>
      {byPace.length>0&&<section className="practice-pace-breakdown" aria-label={t('gameSpeed')}><h4>{t('gameSpeed')}</h4><ul>{byPace.map(row=><li key={row.scale} data-pace={row.scale}><span>{Math.round(row.scale*100)}%</span><b>{row.successes}/{row.attempts}</b><strong>{Math.round(row.successes*100/row.attempts)}%</strong></li>)}</ul></section>}
      {recentResults.length>0&&<section className="practice-recent" aria-label={`${t('recent')} · ${t(practiceObjectiveKey(s))}`}>
        <h4>{t('recent')} · {t(practiceObjectiveKey(s))}</h4>
        <ol>{recentResults.map(row=>{
          const feedback=row.failure?(row.failure.kind==='label'?t(row.failure.key):reasonText(lang,row.failure.key)):null;
          const label=`${t('kickN',{n:row.attempt})} · ${t(practiceObjectiveKey(s))} ${row.achieved?'1/1':'0/1'} · ${t(row.outcome)} · ${Math.round(row.scale*100)}%${feedback?' · '+feedback:''}`;
          return <li key={row.attempt} data-achieved={row.achieved} data-outcome={row.outcome} data-pace={row.scale} aria-label={label} title={label}><small>{row.attempt}</small><b aria-hidden="true">{row.achieved?'✓':'×'}</b></li>;
        })}</ol>
        {focus&&<p className="practice-common-failure"><b>{t('weak',{z:focus.failure.kind==='label'?t(focus.failure.key):reasonText(lang,focus.failure.key)})}</b> · {focus.count}×</p>}
      </section>}
      {tour&&<p className="note">{t('targetTourT')} · {targetTourCompleted(tour)}/{TARGET_TOUR_ORDER.length}</p>}
      {s.limit&&!tour&&p.attempts>=s.limit&&<p className="note practice-set-complete">{t('practiceSetComplete')}</p>}
      <p className="note">{t('practiceSummaryD')}</p>
      <button className="line practice-summary-back" onClick={back}><b>{backText}</b></button>
    </section>
  </Panel>;
}
