import {RUN_UP_ORDER} from '../core/kick';
import {kickKey,runKey} from './Kicks';
import {PracticeScoreImage} from './ScoreImage';
import {ScorePreview} from './ResultActions';
import {linkTo} from '../app/playLink';
import {withLink} from '../core/arrival';
import {practiceScoreModel,practiceScoreText} from '../app/shareScore';
import {KeeperOutcomeReport} from './KeeperOutcomeReport';
import {useId,useMemo,useState} from 'react';
import {useClub} from '../app/club';
import {alternateCardTrial} from '../app/cardTrial';
import {useGame} from '../app/store';
import {commonPracticeFailure,practiceKeeperOutcomes,trialTechniqueBreakdown,type PracticeResult} from '../app/practiceProgress';
import {practiceObjectiveKey,focusedRunUpScenario,focusedOpponentScenario,recommendPracticeFollowUp} from '../app/practiceSummary';
import {zoneForView} from '../core/targetDrill';
import {cardOf} from '../core/cards';
import {TARGET_TOUR_ORDER,targetTourCompleted} from '../core/targetTour';
import {cardText,reasonText,type Key} from '../i18n';
import {useCtl,useT} from './hooks';
import {Panel} from './Menus';
import './practice-summary.css';

export function PracticeSummaryScreen(){
  const persistent=useGame(s=>s.persistent),profile=useClub(s=>s.profile),squad=profile.squad;
  const t=useT(),ctl=useCtl(),summary=useGame(s=>s.practiceSummary),lang=useGame(s=>s.lang);
  const [shared,setShared]=useState<typeof summary>(null);
  const share=useMemo(()=>summary?practiceScoreModel(summary.progress,summary.recentResults,t(summary.scenario.trialCard?.maxPreview?'cardTrialMax':'practiceSummaryT'),t(summary.scenario.view),t(practiceObjectiveKey(summary.scenario)),t(summary.scenario.difficulty),t('gameSpeed')):null,[summary,t]);
  if(!summary)return null;
  const {scenario:s,progress:p,tour,byPace,byRunUp,byOpponent,recentResults}=summary,opponent=s.mixedOpponent?null:cardOf(s.view==='shooter'?s.keeper:s.shooter);
  const back=()=>{if(s.returnToPracticeSummary&&ctl.canReturnToPracticeSummary){ctl.returnToPracticeSummary();return;}if(s.returnToResult&&ctl.canReturnToResult){ctl.returnToResult();return;}if(s.trialCard&&ctl.canReturnToShop){ctl.returnToShop();return;}if(s.trialCard&&ctl.canReturnToTeam){ctl.returnToTeam();return;}useGame.getState().set({screen:s.trialCard?.origin==='shop'?'shop':s.trialCard?'team':s.returnToSetup?'setup':s.returnToStats?'stats':'solo',...(s.returnToStats?{statsRole:s.view}:{}),practiceSummary:null});}
  const followUp=recommendPracticeFollowUp(summary),alternate=alternateCardTrial(summary,profile)?.trialCard;
  const rate=Math.round(100*p.successes/p.attempts),keeperOutcomes=s.human==='keeper'?practiceKeeperOutcomes(byPace):null;
  const techniques=s.human==='shooter'&&s.trialCard?trialTechniqueBreakdown(recentResults,p.attempts):[];
  const backText=s.returnToPracticeSummary&&ctl.canReturnToPracticeSummary?`${t('back')} · ${t('practiceSummaryT')}`:s.returnToResult&&ctl.canReturnToResult?`${t('back')} · ${t('finished')}`:s.trialCard?`${t('back')} · ${t(s.trialCard.origin==='shop'?'shop':'cards')}`:s.returnToStats?`${t('back')} · ${t('stats')}`:t(s.returnToSetup?'scoutReturn':'practice');
  return <Panel title={t('practiceSummaryT')} onBack={back} foot={<button className="big practice-summary-repeat" data-primary onClick={()=>summary.reference?ctl.startPractice(s,null,summary.reference):ctl.startPractice(s)}><b>{t('again')}</b></button>}>
    <section className="practice-summary">
      {!persistent&&<p className="warn persistence-warning" role="alert">{t('notSaved')}</p>}
      <h3>{t(s.view)} · {t(s.difficulty)}</h3>
      {s.trialCard&&<p className="note trial-card-label">{t(s.trialCard.maxPreview?'cardTrialMax':'cardTrial')} · {cardText(lang,cardOf(s.trialCard.id)!.profile,'name')} · {t('levelN',{n:s.trialCard.level})}{s.trialCard.preview&&<> · {t('notOwned')}</>}</p>}
      <p className="note">{s.mixedOpponent?<>{t('opponent')}: {t('random')} · </>:opponent&&<>{t('opponent')}: {cardText(lang,opponent.profile,'name')} · </>}{t('gameSpeed')} {Math.round(s.scale*100)}%</p>
      {s.mixedRunUp&&<p className="note">{t('runUpT')} · {t('runUpMixed')}</p>}
      {s.keeperZone!==undefined&&<p className="note">{t('zonesKeep')} · {t(`z${zoneForView(s.keeperZone,'keeper')}`)}</p>}
      <div className="practice-summary-score">
        <span>{t(practiceObjectiveKey(s))}</span><b>{p.successes}/{p.attempts}</b><strong>{rate}%</strong>
      </div>
      {alternate&&<button type="button" className="line practice-trial-switch" onClick={()=>ctl.switchCardTrialLevel()}><b>{t(alternate.maxPreview?'cardTrialMax':'cardTrial')} · {t('levelN',{n:alternate.level})}</b></button>}
      {keeperOutcomes&&keeperOutcomes.saves+keeperOutcomes.goals+keeperOutcomes.offTarget===p.attempts&&<KeeperOutcomeReport outcomes={keeperOutcomes}/>}
      {summary.recordImproved&&<p className="practice-new-best" role="status">{t('survivalNewBest')}</p>}
      {summary.previous&&<p className="res-rematch-comparison practice-set-comparison">{t('rematchPrevious',{n:summary.previous.successes,m:summary.previous.attempts})} → {p.successes}/{p.attempts}</p>}
      <dl className="stats">
        <div className="stat"><dt>{t('kicks')}</dt><dd>{p.attempts}{s.limit&&!tour?`/${s.limit}`:''}</dd></div>
        <div className="stat"><dt>{t('best')}</dt><dd>{p.best}</dd></div>
      </dl>
      {byPace.length>0&&<section className="practice-pace-breakdown" aria-label={t('gameSpeed')}><h4>{t('gameSpeed')}</h4><ul>{byPace.map(row=><li key={row.scale} data-pace={row.scale}><span>{Math.round(row.scale*100)}%</span><b>{row.successes}/{row.attempts}</b><strong>{Math.round(row.successes*100/row.attempts)}%</strong>{!!row.reactionSamples&&row.reactionTotalMs!==undefined&&row.bestReactionMs!==undefined&&<small className="practice-pace-reaction">{t('avgReaction')} {Math.round(row.reactionTotalMs/row.reactionSamples)}ms ({t('kicks')} {row.reactionSamples}) · {t('bestReaction')} {Math.round(row.bestReactionMs)}ms</small>}</li>)}</ul></section>}
      {techniques.length>0&&<section className="trial-technique-breakdown" aria-label={t('kicksT')+' · '+t('goals')}>
        <h4>{t('kicksT')} · {t('goals')}</h4>
        <ul>{techniques.map(row=><li key={(row.technique??'none')+row.signature} data-technique={row.technique??'none'}>
          <span>{row.technique===null?t('releaseNoInput'):t(kickKey(row.technique))}{row.signature&&<small>★ {t('signatureT')}</small>}</span><b>{row.goals}/{row.attempts}</b>
        </li>)}</ul>
      </section>}
      {s.mixedRunUp&&byRunUp?.length>0&&<section className="practice-runup-breakdown" aria-label={t('runUpT')}><h4>{t('runUpT')} · {t(practiceObjectiveKey(s))}</h4><ul>{[...byRunUp].sort((a,b)=>a.scale-b.scale||RUN_UP_ORDER.indexOf(a.runUp)-RUN_UP_ORDER.indexOf(b.runUp)).map(row=><li key={row.runUp+row.scale} data-run-up={row.runUp} data-pace={row.scale}><span>{t(runKey(row.runUp))} · {Math.round(row.scale*100)}%</span><b>{row.successes}/{row.attempts}</b><button aria-label={t('practice')+' · '+t(runKey(row.runUp))+' · '+Math.round(row.scale*100)+'%'} onClick={()=>{const next=focusedRunUpScenario(summary,row.runUp,row.scale);if(next)ctl.focusPracticeFromSummary(next);}}>{t('practice')}</button></li>)}</ul></section>}
      {s.mixedOpponent&&byOpponent?.length>0&&<details className="practice-runup-breakdown practice-rival-breakdown" open={byOpponent.length<=6}><summary>{t('opponent')} · {t(practiceObjectiveKey(s))} ({byOpponent.length})</summary><ul>{[...byOpponent].sort((a,b)=>a.scale-b.scale||b.attempts-a.attempts||a.opponentId.localeCompare(b.opponentId)).map(row=>{const rival=cardOf(row.opponentId);if(!rival)return null;const name=cardText(lang,rival.profile,'name'),next=focusedOpponentScenario(summary,row.opponentId,row.scale,squad);return <li key={row.opponentId+row.scale} data-practice-rival={row.opponentId} data-pace={row.scale}><span>{name} · {Math.round(row.scale*100)}%</span><b>{row.successes}/{row.attempts}</b><button disabled={!next} aria-label={t('practice')+' · '+name+' · '+Math.round(row.scale*100)+'%'} onClick={()=>{if(next)ctl.focusPracticeFromSummary(next);}}>{t('practice')}</button></li>;})}</ul></details>}
      {followUp&&<section className="practice-remedial"><p>{t('weak',{z:followUp.feedback.kind==='reason'?reasonText(lang,followUp.feedback.key):t(followUp.feedback.key)})} · {followUp.count}× · {Math.round(s.scale*100)}%</p><button className="line practice-remedial-drill" onClick={()=>ctl.focusPracticeFromSummary(followUp.scenario)}><b>{t('drill')} · {t(followUp.objective)}</b><span>{t(followUp.objective==='readDrillT'?'readDrillD':'releaseDrillD')}</span></button></section>}
      {(byPace.some(r=>(r.reactionSamples??0)>0)||recentResults.some(r=>r.reactionMs!=null||r.releaseBeforeMs!=null))&&<p className="note practice-clock-note">{t('practiceGameClockD')}</p>}
      <PracticeRecent rows={recentResults} objective={practiceObjectiveKey(s)} retry={attempt=>ctl.practiceFromSummary(attempt)}/>
      {tour&&<p className="note">{t('targetTourT')} · {targetTourCompleted(tour)}/{TARGET_TOUR_ORDER.length}</p>}
      {s.limit&&!tour&&p.attempts>=s.limit&&<p className="note practice-set-complete">{t('practiceSetComplete')}</p>}
      <p className="note">{t('practiceSummaryD')}</p>
      {share&&<section className="practice-share"><button type="button" className="line practice-share-toggle" aria-expanded={shared===summary} onClick={()=>setShared(v=>v===summary?null:summary)}>{t('shareScore')}</button>
        {shared===summary&&<ScorePreview text={withLink(practiceScoreText(share,t('appName')),linkTo('share'))}><PracticeScoreImage model={share}/></ScorePreview>}</section>}
      <button className="line practice-summary-back" onClick={back}><b>{backText}</b></button>
    </section>
  </Panel>;
}

/** A visible per-attempt detail, also usable on touch screens where titles
 * are inaccessible. Only the stored result and recorded feedback are shown. */
function PracticeRecent({rows,objective,retry}:{rows:readonly PracticeResult[];objective:Key;retry:(attempt:number)=>void}){
  const t=useT(),lang=useGame(s=>s.lang),id=useId();
  const [selection,setSelection]=useState<{rows:readonly PracticeResult[];attempt:number}|null>(null);
  const selected=selection?.rows===rows?rows.find(r=>r.attempt===selection.attempt):rows.at(-1);
  if(!selected)return null;
  const focus=commonPracticeFailure(rows),rival=selected.opponentId?cardOf(selected.opponentId):null;
  const feedback=(row:PracticeResult)=>row.failure?(row.failure.kind==='label'?t(row.failure.key):reasonText(lang,row.failure.key)):null;
  const techniqueText=(row:PracticeResult)=>row.playedTechnique===undefined?null:row.playedTechnique===null?t('releaseNoInput'):t(kickKey(row.playedTechnique))+(row.signatureUsed?' · ★ '+t('signatureT'):'');
  const label=(row:PracticeResult)=>`${t('kickN',{n:row.attempt})} · ${t(objective)} ${row.achieved?'1/1':'0/1'} · ${t(row.outcome)} · ${Math.round(row.scale*100)}%${techniqueText(row)?' · '+techniqueText(row):''}${feedback(row)?' · '+feedback(row):''}`;
  return <section className="practice-recent" aria-label={`${t('recent')} · ${t(objective)}`}>
    <h4>{t('recent')} · {t(objective)}</h4>
    <ol>{rows.map(row=><li key={row.attempt} data-achieved={row.achieved} data-outcome={row.outcome} data-pace={row.scale} aria-label={label(row)}>
      <button type="button" aria-label={label(row)} aria-controls={id} aria-pressed={row.attempt===selected.attempt} onClick={()=>setSelection({rows,attempt:row.attempt})}>
        <small>{row.attempt}</small><b aria-hidden="true">{row.achieved?'✓':'×'}</b>
      </button>
    </li>)}</ol>
    <div id={id} className="practice-recent-detail" data-attempt={selected.attempt} aria-live="polite">
      <h4>{t('details')} · {t('kickN',{n:selected.attempt})}</h4>
      <p>{t(objective)} {selected.achieved?'1/1':'0/1'} · {t(selected.outcome)} · {Math.round(selected.scale*100)}%</p>
      {techniqueText(selected)&&<p className="practice-recent-technique">{techniqueText(selected)}</p>}
      {selected.runUp&&<p>{t('runUpT')}: {t(runKey(selected.runUp))}</p>}
      {rival&&<p className="practice-recent-opponent">{t('opponent')}: {cardText(lang,rival.profile,'name')}</p>}
      {(selected.reactionMs!=null||(selected.releaseBeforeMs!==undefined&&selected.playedTechnique!==null)||selected.speedKmh!==undefined)&&<p className="practice-recent-measurements">
        {selected.reactionMs!=null&&<span>{t('reaction',{n:selected.reactionMs})}</span>}
        {selected.releaseBeforeMs!==undefined&&selected.playedTechnique!==null&&<span>{selected.releaseBeforeMs===null?t('releaseNoInput'):t('releaseBefore',{n:selected.releaseBeforeMs})}</span>}
        {selected.speedKmh!==undefined&&<span>{t('speed',{n:selected.speedKmh})}</span>}
      </p>}
      {feedback(selected)&&<p className="practice-recent-feedback">{feedback(selected)}</p>}
      {selected.retrySetup&&<button type="button" className="practice-retry-attempt" aria-label={t('rvRetry')+' · '+t('kickN',{n:selected.attempt})} onClick={()=>retry(selected.attempt)}>{t('rvRetry')}</button>}
    </div>
    {focus&&<p className="practice-common-failure"><b>{t('weak',{z:focus.failure.kind==='label'?t(focus.failure.key):reasonText(lang,focus.failure.key)})}</b> · {focus.count}×</p>}
  </section>;
}
