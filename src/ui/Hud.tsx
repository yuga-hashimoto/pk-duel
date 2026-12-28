import './replay-visibility.css';
import { targetTourCompleted,targetTourDone,TARGET_TOUR_ORDER } from '../core/targetTour';
import {useState} from 'react';
import {OpponentScout} from './OpponentScout';
import { ReplayStillButton } from './ReplayStill';
import { ReplayScrubber } from './ReplayScrubber';
import { COURSES } from '../app/scenarios';
import { tutorialInstructions } from '../app/tutorialInstructions';
import { useGame } from '../app/store';
import {zoneForView} from '../core/targetDrill';
import { KICKS_EACH } from '../core/match';
import { cardOf } from '../core/cards';
import { releaseFeedbackKey } from '../core/releaseReport';
import { cardText, reasonText } from '../i18n';
import { Avatar } from './Avatar';
import { readDirectionKey, readVerdictKey } from './ReadReview';
import { PracticeCourseButton } from './CourseMap';
import { ReplayDecisionReview } from './DecisionReview';
import { useCtl, useMenuNav, useT } from './hooks';
import { Feints, kickKey, KickPicker } from './Kicks';
import { DuelBits, Matchup, Stamps, useTeamName, Versus } from './Online';
import { scoreMarkKey, scoreMetric, visibleScoreKicks, type ScoreMetric } from './scoreSemantics';

function Dots({ kicks, slots, metric, active }: { kicks: readonly boolean[]; slots: number; metric: ScoreMetric;active:boolean }) {
  const t = useT();
  return <span className="dots" role="list" aria-label={`${t(metric)}: ${kicks.filter(Boolean).length}/${Math.max(slots,kicks.length+(active?1:0))}`}>
    {visibleScoreKicks(kicks, slots,active).map(k => <i key={k.n} role="listitem" aria-current={k.current?'step':undefined} aria-label={`${t('kickN', { n: k.n })}: ${t(scoreMarkKey(metric, k.result))}`} data-k={k.result === undefined ? '' : k.result ? 'in' : 'out'} />)}
  </span>;
}
function Score() {
  const t = useT(), named = useTeamName(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang), so = h.mode === 'shootout' || h.mode === 'duel', m = useGame((s) => s.duel?.match);
  const metric = scoreMetric(h.mode, h.daily||!!h.survival);
  const opp = cardOf(h.opponent)?.profile, count = (k: readonly boolean[]) => k.filter(Boolean).length, face = (seat: number) => { const p = m!.players[seat]!; return <Avatar avatar={p.avatar ?? ''} fallback={p.squad.takers[0]!} />; };
  if (h.mode === 'tutorial' || h.mode === 'practice') return <div className="score solo"><b>{t(h.trialCard?'cardTrial':h.mode)}</b>{h.trialCard&&<span className="trial-card-label">{cardText(lang,cardOf(h.trialCard.id)!.profile,'name')} · {t('levelN',{n:h.trialCard.level})}{h.trialCard.preview&&<> · {t('notOwned')}</>}</span>}<span className="who">{opp && cardText(lang, opp, 'name')}</span>
    {h.mode==='practice'&&h.keeperPracticeZone!=null&&<span className="keeper-practice-zone">{t('zonesKeep')} · {t(`z${zoneForView(h.keeperPracticeZone,'keeper')}`)}</span>}
    {h.mode === 'practice' && h.targetDrill && <span className="target-drill-aim">{t('targetDrillAim',{z:t(`z${h.targetDrill.zone}`)})}</span>}
    {h.mode === 'practice' && h.practice && <div className="practice-progress">{h.practiceLimit&&<span className="practice-set-progress">{t('kicks')} <strong>{h.practice.attempts}/{h.practiceLimit}</strong></span>}<span>{t(h.baitDrill?'rvFeintBaited':h.releaseDrill?'releaseWithin':h.targetDrill ? 'targetDrillHits' : h.readDrill ? 'readDrillHits' : h.role === 'keeper' ? 'saves' : 'goals')} <strong>{h.practice.successes}/{h.practice.attempts}</strong></span><span>{t('best')} <strong>{h.practice.best}</strong></span>{h.outcome&&!h.replay&&h.practiceRecord!=null&&<span className="practice-personal-best">{t('practicePersonalBest',{n:h.practiceRecord})}{h.practiceRecordNew&&<strong role="status"> · {t('survivalNewBest')}</strong>}</span>}{h.targetTour&&<span className="target-tour-progress">{t('targetTourT')} <strong>{targetTourCompleted(h.targetTour)}/{TARGET_TOUR_ORDER.length}</strong></span>}{h.outcome&&!h.replay&&h.tourRecord&&(h.tourRecord.best>0||!h.tourRecord.eligible)&&<span className="tour-personal-best">{h.tourRecord.best>0&&t('tourPersonalBest',{n:h.tourRecord.best})}{h.tourRecord.newBest&&<strong role="status"> · {t('survivalNewBest')}</strong>}{!h.tourRecord.eligible&&<span className="tour-ineligible"> {t('tourRecordIneligible')}</span>}</span>}{h.practicePace&&<span className="practice-pace">{t('gameSpeed')} <strong>{Math.round(h.practicePace.current*100)}%</strong></span>}</div>}
  </div>;
  const slots=so ? (h.mode==='shootout'&&h.suddenOnly?Math.min(KICKS_EACH,Math.max(1,h.kick)):KICKS_EACH) : h.total;
  const live=!h.outcome&&!h.replay;
  return (
    <div className="score">
      <div className={`side you${so ? '' : ' solo-score'}`}>{m && face(m.seat)}<b className={so ? undefined : 'score-unit'}>{m ? m.players[m.seat].name : t(so ? 'you' : metric)}</b><Dots kicks={h.you} slots={slots} metric={metric} active={live&&(!so||h.role==='shooter')} /><strong>{count(h.you)}</strong></div>
      {so ? <div className="side cpu"><strong>{count(h.cpu)}</strong><Dots kicks={h.cpu} slots={slots} metric="goals" active={live&&h.role==='keeper'} /><b>{m ? named(m.players[m.seat ? 0 : 1]) : 'AI'}</b>{m && face(m.seat ? 0 : 1)}</div> : null}
      <div className="meta">{h.stake ? <em>{t(h.stake)}</em> : null}<span>{t('kickN', { n: h.kick })}</span>{m ? m.stake > 0 && <span className="coin">{(m.stake * 2).toLocaleString()}</span> : <span>{t(h.difficulty)}</span>}<span className="who">{opp && cardText(lang, opp, 'name')}</span></div>
    </div>
  );
}

function Banner() {
  const t = useT(), ctl=useCtl(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang);
  if (!h.outcome || h.replay) return null;
  const drill = h.mode === 'practice', release=drill&&h.role==='shooter'?ctl.sim?.releaseAnalysis:null;
  return (
    <div className={`banner ${h.success ? 'good' : 'bad'}`} role="status">
      <strong>{t(h.outcome)}</strong>
      {h.reason && <p>{reasonText(lang, h.reason)}</p>}
      {drill&&ctl.practiceSetComplete&&<p className="target-tour-complete">{t('practiceSetComplete')}</p>}
      {drill&&h.targetTour&&targetTourDone(h.targetTour)&&<p className="target-tour-complete">{t('targetTourComplete')}</p>}
      {drill && h.targetDrill?.hit != null && <p className="target-drill-result" data-hit={h.targetDrill.hit}>{t(h.targetDrill.hit ? 'targetDrillHit' : 'targetDrillMiss')}</p>}
      {drill && h.readDrill?.result && <p className="read-drill-result" data-correct={h.readDrill.result.verdict==='correct'}>
        {t('trueTell')}: {t(readDirectionKey(h.readDrill.result.side))} · {t('you')}: {h.readDrill.result.choice===null?t('rvNoInput'):t(readDirectionKey(h.readDrill.result.choice))} · {t(readVerdictKey(h.readDrill.result.verdict))}
      </p>}
      {drill&&h.baitDrill?.grade&&<p className="release-drill-result bait-drill-result" data-correct={h.baitDrill.grade==='baited'}>{t(h.baitDrill.grade==='baited'?'rvFeintBaited':h.baitDrill.grade==='noFeint'?'rvNoInput':h.baitDrill.grade==='plan'?'rvFeintPlan':h.baitDrill.grade==='punish'?'rvFeintPunish':'unknown')}</p>}
      {drill&&h.releaseDrill?.grade&&<p className="release-drill-result" data-correct={h.releaseDrill.grade==='within'}>{t(h.releaseDrill.grade==='within'?'releaseWithin':h.releaseDrill.grade==='early'?'early':h.releaseDrill.grade==='late'?'releasePenalty':'releaseNoInput')}</p>}
      <div className="chips">
        {h.signature && <span className="sig">{t('sigUsed')}</span>}{drill && <span>{t(kickKey(h.technique))}</span>}
        {h.speed !== null && <span>{t('speed', { n: h.speed })}</span>}
        {drill && h.reaction !== null && <span>{t('reaction', { n: h.reaction })}</span>}
        {release&&!h.releaseDrill && <span>{t(releaseFeedbackKey(release))}</span>}
      </div>
    </div>
  );
}

export function TutorialCard() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), tu = h.tutorial, paused = useGame((s) => s.paused), lang = useGame((s) => s.lang);
  const interactiveResult = !!tu && !tu.watch && h.outcome !== null && !h.replay;
  useMenuNav(interactiveResult && !paused);
  if (!tu || h.replay) return null;
  const course = COURSES[tu.course], s = course[tu.step]!, last = tu.step === course.length - 1;
  const instructions = tutorialInstructions(s, h.device);
  return (
    <aside className="tut" data-menu>
      <small>{tu.step + 1} / {course.length}</small><h3>{t(instructions.title)}</h3><p>{instructions.body.map(key => t(key)).join(' ')}</p>
      {instructions.otherControls && !interactiveResult && <span className="tut-other">{t('tOtherControls')}</span>}
      {interactiveResult && tu.readSide !== undefined && <p className="tut-read">{t('trueTell')}: <b>{t(tu.readSide < 0 ? 'left' : tu.readSide > 0 ? 'right' : 'readCenter')}</b> · {tu.done ? reasonText(lang, 'goodRead') : t('tryAgain')}</p>}
      <div className="tut-actions">
        {(tu.watch || tu.done) && <button data-primary onClick={() => ctl.tutorialNext()}>{t(tu.single?'back':!last?'next':tu.course==='first'?'toMatch':'tutDone')}</button>}
        {interactiveResult && <><button data-primary={!tu.done ? '' : undefined} className={tu.done ? 'secondary' : undefined} onClick={() => ctl.tutorialRetry()}>{t('rvRetry')}</button><button className="secondary" onClick={() => ctl.tutorialReview()}>{t('rvReview')}</button></>}
        <button className="ghost" onClick={() => ctl.tutorialExit()}>{t('skip')}</button>
      </div>
    </aside>
  );
}

export function Play() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), paused = useGame((s) => s.paused), versus = useGame((s) => s.duel?.phase === 'versus');
  const practiceReplay=h.mode==='practice'&&h.replay,clean=practiceReplay&&!!h.reviewHidden;
  const graphicsLost=useGame(s=>s.graphicsLost);
  const [courseOpen,setCourseOpen]=useState(false),[stillOpen,setStillOpen]=useState(false);
  useMenuNav(h.mode==='practice'&&h.outcome!==null&&!paused&&!courseOpen&&!(stillOpen&&practiceReplay&&h.reviewPaused&&!clean));
  if (versus) return <div className="hud"><div className="hud-content" inert={paused}><Versus />{graphicsLost&&<p className="graphics-warning" role="status">{t('graphicsOnline')}</p>}</div>{paused && <Pause />}</div>;
  return (
    <div className={`hud ${h.replay&&!clean ? 'letter' : ''} ${clean?'clean-replay':''}`}>
      <div className="hud-content" inert={paused}>
      {graphicsLost&&!paused&&h.mode==='duel'&&<p className="graphics-warning" role="status">{t('graphicsOnline')}</p>}
      {clean&&<div aria-hidden="true" className="replay-reveal-surface" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();ctl.practiceToggleControls();}}/>}
      {!clean&&<Score />}
      {!clean&&h.mode === 'practice' && h.replay && !paused && ctl.sim?.result && <ReplayDecisionReview result={ctl.sim.result} role={h.role} />}
      <button className="pause" aria-label={t('pause')} onClick={() => ctl.pause()}><i /><i /></button>
      {!clean&&<>
      {h.intro && !h.tutorial && <div className={h.taker ? 'intro up' : 'intro'}>{t(h.role === 'shooter' ? 'roleShoot' : 'roleKeep')}</div>}
      {h.hint && (h.keys || !h.choosing) && <div className="hint">{t(h.hint)}</div>}
      <Matchup /><KickPicker /><Feints /><DuelBits /><Stamps />
      <Banner />
      {h.mode === 'practice' && h.outcome && <div className="drill-controls" data-menu onPointerDown={e=>e.stopPropagation()}>{h.replay ? <>{h.reviewInfo&&<p className="review-info">{t('rvTime',{n:h.reviewInfo.time})} · {t('rvInput',{n:h.reviewInfo.input})} · {t('rvMine',{n:h.reviewInfo.mine})} · {t('rvTheirs',{n:h.reviewInfo.opponent})}</p>}{h.reviewTimeline&&<ReplayScrubber timeline={h.reviewTimeline} seek={time=>ctl.practiceSeek(time)}/>}<button data-primary onClick={()=>ctl.practiceToggle()}>{t(h.reviewPaused?'rvPlay':'rvStop')}</button><button className="replay-rate" onClick={()=>ctl.practiceCycleRate()}>{t('gameSpeed')} · {Math.round((h.reviewRate??.5)*100)}%</button>{ctl.practiceCanLoop&&<button className="replay-runup-loop" aria-pressed={!!h.reviewLoop} onClick={()=>ctl.practiceToggleLoop()}>{t('rvLoopRunup')}</button>}<button aria-pressed={h.reviewMarks!==false} onClick={()=>ctl.practiceToggleMarks()}>{t('marks')} · {t(h.reviewMarks===false?'off':'on')}</button><button onClick={()=>ctl.practicePlant()}>{t('rvPlant')}</button><button onClick={()=>ctl.practiceSeek(0)}>{t('rvStrike')}</button><button onClick={()=>ctl.practiceAngle()}>{t('rvAngle')} · {t(h.reviewAngle==='wide'?'rvAngleWide':h.reviewAngle==='net'?'rvAngleNet':h.reviewAngle==='front'?'keeper':'rvStrike')}</button>{h.reviewPaused&&<ReplayStillButton open={stillOpen} onOpenChange={setStillOpen}/>}</> : <><button data-primary={!ctl.practiceSetComplete?'':undefined} onClick={()=>ctl.practiceReview()}>{t('rvReview')}</button>{ctl.sim?.result&&<PracticeCourseButton result={ctl.sim.result} role={h.role} release={ctl.sim.releaseAnalysis} targetZone={h.targetDrill?.zone} keeperZone={h.keeperPracticeZone??undefined} read={h.readDrill?.result??undefined} open={courseOpen} onOpenChange={setCourseOpen}/>}</>}{!ctl.practiceSetComplete&&<><button onClick={()=>ctl.practiceRetry()}>{t('rvRetry')}</button><button onClick={()=>ctl.practiceNext()}>{t(h.targetTour&&targetTourDone(h.targetTour)?'again':'next')}</button></>}{ctl.canReturnToMatchSetup&&<button className="scout-return" onClick={()=>ctl.returnToMatchSetup()}>{t('scoutReturn')}</button>}{ctl.canReturnToStats&&<button className="stats-return" onClick={()=>ctl.returnToStats()}>{t('back')} · {t('stats')}</button>}{ctl.canReturnToTeam&&<button className="team-return" onClick={()=>ctl.returnToTeam()}>{t('back')} · {t('cards')}</button>}{ctl.canReturnToShop&&<button className="shop-return" onClick={()=>ctl.returnToShop()}>{t('back')} · {t('shop')}</button>}{ctl.canReturnToPracticeSummary&&<button className="practice-review-return" onClick={()=>ctl.returnToPracticeSummary()}>{t('back')} · {t('practiceSummaryT')}</button>}{ctl.canReturnToResult&&<button className="result-return" onClick={()=>ctl.returnToResult()}>{t('back')} · {t('finished')}</button>}{(!h.replay||ctl.practiceSetComplete)&&ctl.canFinishPractice&&<button data-primary={!h.replay&&ctl.practiceSetComplete?'':undefined} className="practice-finish" onClick={()=>ctl.finishPractice()}>{t('finishPractice')}</button>}{!h.replay&&h.practicePace?.next&&<button className="practice-advance" aria-label={`${t('next')} · ${t('gameSpeed')} ${Math.round(h.practicePace.next*100)}%`} onClick={()=>ctl.practiceAdvanceSpeed()}>{Math.round(h.practicePace.current*100)}% → {Math.round(h.practicePace.next*100)}%</button>}</div>}
      {h.replay && h.mode !== 'practice' && <div className="replay"><b>{t('replay')}</b><span>{t('trueTell')}</span><small>{t('tapSkip')}</small></div>}
      <TutorialCard />
      </>}
      {practiceReplay&&<div className="replay-visibility" data-menu><button type="button" data-primary={clean?'':undefined} onClick={()=>ctl.practiceToggleControls()}>{t(clean?'rvShowControls':'rvHideControls')}</button></div>}
      </div>
      {paused && <Pause />}
    </div>
  );
}

export function Pause() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel !== null), h=useGame(s=>s.hud);
  const [scout,setScout]=useState(false);useMenuNav(true);
  const pauseReason=useGame(s=>s.pauseReason),graphicsLost=useGame(s=>s.graphicsLost);
  const opponent=!duel&&h.mode!=='tutorial'&&h.mode!=='duel'?cardOf(h.opponent):null;
  if (duel) return <div className="veil" data-menu data-menu-modal role="dialog" aria-modal="true" aria-label={t('online')}><h2>{t('online')}</h2>{graphicsLost&&<p role="status">{t('graphicsOnline')}</p>}<button className="big" data-primary autoFocus onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button onClick={() => ctl.quit()}>{t('giveUp')}</button><p>{t('giveUpD')}</p></div>;
  if(scout&&opponent)return <div className="veil pause-scout" data-menu data-menu-modal role="dialog" aria-modal="true" aria-label={t('scouting')}>
    <header><h2>{t('scouting')}</h2></header>
    <div className="pause-scout-body" role="region" aria-label={t('scouting')} tabIndex={0} onKeyDown={e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key))e.stopPropagation();}}>
      <OpponentScout card={opponent} difficulty={h.difficulty}/>
    </div>
    {graphicsLost&&<p role="status">{t('graphicsWaiting')}</p>}<div className="pause-scout-actions"><button autoFocus onClick={()=>setScout(false)}>{t('back')}</button><button className="big" data-primary disabled={graphicsLost} onClick={()=>ctl.resume()}><b>{t('resume')}</b></button></div>
  </div>;
  return <div className="veil" data-menu data-menu-modal role="dialog" aria-modal="true" aria-label={t('pause')}><h2>{t('pause')}</h2>{graphicsLost?<p role="status">{t('graphicsWaiting')}</p>:pauseReason==='graphics'?<p role="status">{t('graphicsRestored')}</p>:pauseReason==='controller'&&<p role="status">{t('padLostPause')}</p>}<button className="big" data-primary autoFocus disabled={graphicsLost} onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button disabled={graphicsLost} onClick={() => ctl.restart()}>{t('restart')}</button>{graphicsLost&&<button onClick={()=>location.reload()}>{t('graphicsReload')}</button>}{opponent&&<button onClick={()=>setScout(true)}>{t('scouting')}</button>}{ctl.canReturnToMatchSetup&&<button className="scout-return" onClick={()=>ctl.returnToMatchSetup()}>{t('scoutReturn')}</button>}{ctl.canReturnToStats&&<button className="stats-return" onClick={()=>ctl.returnToStats()}>{t('back')} · {t('stats')}</button>}{ctl.canReturnToTeam&&<button className="team-return" onClick={()=>ctl.returnToTeam()}>{t('back')} · {t('cards')}</button>}{ctl.canReturnToShop&&<button className="shop-return" onClick={()=>ctl.returnToShop()}>{t('back')} · {t('shop')}</button>}{ctl.canReturnToPracticeSummary&&<button className="practice-review-return" onClick={()=>ctl.returnToPracticeSummary()}>{t('back')} · {t('practiceSummaryT')}</button>}{ctl.canReturnToResult&&<button className="result-return" onClick={()=>ctl.returnToResult()}>{t('back')} · {t('finished')}</button>}{ctl.canFinishPractice&&<button className="practice-finish" onClick={()=>ctl.finishPractice()}>{t('finishPractice')}</button>}<button onClick={() => ctl.quit()}>{t('quit')}</button></div>;
}

