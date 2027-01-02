import {useCallback,useEffect,useRef,useState} from 'react';
import {useGame} from '../app/store';
import {HEADER_PRACTICE_PACE,isVolleyMode,isGuardedSet,type HeaderAim} from '../core/headerDrill';
import {HEADER_REPLAY_RATE} from '../app/headerReplay';
import {HEADER_TARGET_CROSSES} from '../core/headerTarget';
import {GUARDED_CROSSES,nextGuardedCross} from '../core/guardedCrossChallenge';
import {useCtl,useMenuNav,useT} from './hooks';
import {ReplayScrubber} from './ReplayScrubber';
import './header-practice.css';
export function HeaderPractice(){
  const t=useT(),ctl=useCtl(),hud=useGame(s=>s.headerHud),timeline=useGame(s=>s.headerTimeline),lost=useGame(s=>s.graphicsLost),targetBest=useGame(s=>s.settings.headerTargetBest),guardedBest=useGame(s=>s.settings.guardedCrossBest),cornerBest=useGame(s=>s.settings.cornerBest),volleyBest=useGame(s=>s.settings.volleyCrossBest),persistent=useGame(s=>s.persistent),ref=useRef<HTMLElement>(null);
  const [padConnected,setPadConnected]=useState(false);
  useEffect(()=>{
    const refresh=()=>{try{setPadConnected(!!navigator.getGamepads?.().some(p=>p?.connected));}catch{setPadConnected(false);}};
    refresh();window.addEventListener('gamepadconnected',refresh);window.addEventListener('gamepaddisconnected',refresh);
    return()=>{window.removeEventListener('gamepadconnected',refresh);window.removeEventListener('gamepaddisconnected',refresh);};
  },[]);
  const back=useCallback(()=>{if(useGame.getState().headerHud?.replaying)ctl.stopHeaderReplay();else ctl.exitHeaderPractice();},[ctl]);
  const padConfirm=useCallback((aim:HeaderAim)=>{
    const g=useGame.getState();
    // In a live cross, neutral A means centre, not whichever menu button has focus.
    if(g.screen!=='headerPractice'||g.headerHud?.phase!=='cross'||g.headerHud.replaying||g.graphicsLost)return false;
    ctl.diveHeader(aim);return true;
  },[ctl]);
  useMenuNav(true,back,ref,padConfirm);
  const phase=hud?.phase,mode=hud?.mode,struck=hud?.corner?.struck,replaying=!!hud?.replaying,wasReplay=useRef(false);
  useEffect(()=>{
    if(phase==='cross'||phase==='ready'||phase==='result'||phase==='interrupted'){
      const selector=wasReplay.current&&!replaying?'.header-replay-button':'[data-primary]';
      (ref.current?.querySelector<HTMLButtonElement>(selector)??ref.current?.querySelector<HTMLButtonElement>('[data-primary]'))?.focus();
    }
    wasReplay.current=replaying;
  },[phase,mode,replaying,struck]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.repeat)return;const aim:HeaderAim|undefined=e.code==='Digit1'?-1:e.code==='Digit2'?0:e.code==='Digit3'?1:undefined;if(aim!==undefined){e.preventDefault();ctl.diveHeader(aim);}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[ctl]);
  if(!hud)return null;
  const corner=hud.corner,volley=isVolleyMode(hud.mode)||corner?.finish==='volley';
  // In a corner set the sides alternate: show where the next one comes from.
  const cornerSide=corner&&hud.mode==='guardedSet'&&hud.phase==='result'&&hud.guardedChallenge?nextGuardedCross(hud.guardedChallenge)?.side??corner.side:corner?.side;
  const ready=!replaying&&['ready','result','interrupted'].includes(hud.phase),retry=ready&&(hud.mode==='free'||hud.mode==='volley')&&hud.phase==='result',review=ready&&ctl.canReviewHeader;
  const run=hud.mode==='target'?hud.challenge:null,guardedRun=hud.mode==='guardedSet'?hud.guardedChallenge:hud.mode==='volleySet'?hud.volleyChallenge:null;
  const best=corner?cornerBest:guardedRun?(isVolleyMode(hud.mode)?volleyBest:guardedBest):targetBest;
  const complete=!!run&&run.attempts>=HEADER_TARGET_CROSSES||!!guardedRun&&guardedRun.attempts>=GUARDED_CROSSES;
  const lane=complete&&hud.phase!=='result'?undefined:run?.lanes[Math.max(0,Math.min(HEADER_TARGET_CROSSES-1,run.attempts-(hud.phase==='result'?1:0)))];
  const label=(a:HeaderAim)=>t(a===-1?'left':a===1?'right':'headerCenter');
  const outcome=run&&hud.phase==='result'&&run.last
    ?run.last.grade==='hit'?t('targetDrillHit'):run.last.grade==='wrongLane'?`${t('goal')} · ${t('targetDrillMiss')}`:hud.result==='noContact'?t('headerNoContact'):t('targetDrillMiss')
    :hud.result?t(hud.result==='goal'?'goal':hud.result==='saved'?'saved':hud.result==='miss'?'miss':volley?'volleyNoContact':'headerNoContact'):hud.phase==='contact'?t(volley?'volleyT':'headerContact'):hud.phase==='interrupted'?t('headerInterrupted'):t(volley?'volleyCue':'headerCue');
  const contactLead=hud.phase==='result'?hud.contactLeadMs??null:null;
  const guardReview=hud.phase==='result'&&hud.guarded?hud.guardedReview:null;
  const actualLane=hud.phase==='result'?(run?run.last?.actual??null:hud.goalLane??null):null;
  // Every completed attempt can teach the player something. Never reveal
  // timing guidance during the live cross or while the replay is playing.
  const hint=ready&&hud.phase==='result'&&hud.timingHint
    ?hud.timingHint==='noInput'?t('courseNone')+' · '+t(volley?'volleyCue':'headerCue')
      :t(hud.timingHint==='earlier'?(volley?'volleyEarlier':'headerDiveEarlier'):(volley?'volleyLater':'headerDiveLater'))
    :null;
  const serve=<button className="big" data-primary disabled={lost} onClick={()=>complete?ctl.restartHeaderChallenge():ctl.serveHeader()}><b>{t(complete?'again':'headerServe')}</b></button>;
  return <main className="header-practice" data-corner={cornerSide} data-menu ref={ref}>
    <header><button className="back" onClick={back}>{t('back')}</button><div><h2>{t(corner?'cornerT':hud.guarded?'crossFinishT':'headerT')}</h2><small>{t(volley?'volleyT':corner?'cornerD':hud.guarded?'crossFinishD':'headerD')}{hud.mode==='volleySet'&&' · '+t('headerChallengeT')} · {t('gameSpeed')} {Math.round(100*hud.pace)}%</small></div>
      <strong className="header-score">{run?<>{t('targetDrillHits')} {run.hits}/{run.attempts}<span className="header-target-progress" role="group" aria-label={t('kicks')} dir="ltr">{Array.from({length:HEADER_TARGET_CROSSES},(_,i)=>{
        const verdict=run.history[i],grade=verdict?.grade??'pending';
        const description=grade==='hit'?t('targetDrillHit'):grade==='wrongLane'?t('goal')+' · '+t('targetDrillMiss'):grade==='miss'?t('targetDrillMiss'):t('kickPending');
        return <span key={i} data-grade={grade} role="img" aria-label={t('kickN',{n:i+1})+' · '+description} title={description}>{grade==='hit'?'✓':grade==='wrongLane'?'↔':grade==='miss'?'×':'–'}</span>;
      })}</span></>:guardedRun?<>{t('goals')} {guardedRun.goals}/{guardedRun.attempts}<span className="header-target-progress" role="group" aria-label={t('kicks')} dir="ltr">{Array.from({length:GUARDED_CROSSES},(_,i)=>{
        const verdict=guardedRun.history[i],grade=verdict===undefined?'pending':verdict==='goal'?'hit':'miss';
        const description=verdict===undefined?t('kickPending'):t(verdict==='noContact'?(volley?'volleyNoContact':'headerNoContact'):verdict);
        return <span key={i} data-grade={grade} role="img" aria-label={t('kickN',{n:i+1})+' · '+description} title={description}>{grade==='hit'?'✓':grade==='miss'?'×':'–'}</span>;
      })}</span></>:<>{t('goals')} {volley?hud.volleyGoals??0:hud.pace===1?hud.fastGoals:hud.goals}/{volley?hud.volleyAttempts??0:hud.pace===1?hud.fastAttempts:hud.attempts}</>}</strong>
      {lane!==undefined&&<div className="header-target" role="status"><b>{t('targetDrillAim',{z:label(lane)})}</b><div className="header-target-lanes" dir="ltr" aria-hidden="true">{([-1,0,1] as const).map(a=><span key={a} data-target={a===lane}>{a===lane?'◎ ':''}{label(a)}</span>)}</div></div>}
    </header>
    <footer>{replaying?<><p role="status">{t('rvReview')} · {t('gameSpeed')} {Math.round(100*HEADER_REPLAY_RATE)}%{hud.replayPaused&&<> · {t('rvStop')}</>}{timeline&&<small aria-hidden="true">{t('rvTime',{n:`${Math.round(timeline.current*1000)} ms`})}</small>}</p>{timeline&&<ReplayScrubber timeline={timeline} compact label={t('rvTime',{n:'(ms)'})} seek={time=>ctl.seekHeaderReplay(time)}/>}<div className="header-review-actions" data-jumps={Number(ctl.canJumpHeaderContact)+Number(ctl.canJumpHeaderInput)}>
      <button type="button" className="header-replay-toggle" onClick={()=>ctl.toggleHeaderReplayPause()}>{t(hud.replayPaused?'rvPlay':'rvStop')}</button>
      {ctl.canJumpHeaderInput&&<button type="button" className="header-replay-input" onClick={()=>ctl.jumpHeaderInput()}>{t('rvOwnDecision')}</button>}
      {ctl.canJumpHeaderContact&&<button type="button" className="header-replay-contact" onClick={()=>ctl.jumpHeaderContact()}>{t(volley?'volleyT':'headerContact')}</button>}
      <button className="line header-replay-stop" data-primary onClick={()=>ctl.stopHeaderReplay()}><b>{t('back')} · {t('finished')}</b></button>
    </div></>:<><p role="status">{complete?<>{t(corner?'practiceSetComplete':'headerChallengeComplete')} · {run?.hits??guardedRun?.goals??0}/{guardedRun?GUARDED_CROSSES:HEADER_TARGET_CROSSES}{hud.phase==='result'&&<><br/>{outcome}</>}</>:outcome}{hint&&<small className="header-timing-hint">{hint}</small>}{guardReview&&<small className="header-guard-review" data-keeper={guardReview.keeper} data-aim={guardReview.aim===null?'none':guardReview.aim}><span>{t('courseDive')}: {label(guardReview.keeper)}</span><span>{t('courseAim')}: {guardReview.aim===null?t('courseNone'):label(guardReview.aim)}</span></small>}{actualLane!==null&&<small className="header-crossed-lane"> · {guardReview?t('courseCross')+': ':''}{label(actualLane)}</small>}{contactLead!==null&&<small className="header-contact-timing">{t('rvInput',{n:`-${contactLead} ms`})} · {t('rvClock')}</small>}{ready&&(run||guardedRun)&&best!==null&&<small className="header-personal-best">{t('dailyBest',{n:best})}</small>}{ready&&(run||guardedRun)&&best!==null&&!persistent&&<small className="warn" role="alert">{t('notSaved')}</small>}</p>
      {ready&&corner&&<div className="corner-choices">
        <div role="group" aria-label={t('cornerT')} dir="ltr">{([-1,1] as const).map(a=><button key={a} data-side={a} aria-pressed={cornerSide===a} disabled={lost||hud.mode==='guardedSet'} onClick={()=>ctl.selectCorner({side:a})}>{a<0?'⚑ ':''}{label(a)}{a>0?' ⚑':''}</button>)}</div>
        <div role="group" aria-label={t('readDrillObjective')}>{(['header','volley'] as const).map(f=><button key={f} data-finish={f} aria-pressed={corner.finish===f} disabled={lost} onClick={()=>ctl.selectCorner({finish:f})}>{t(f==='volley'?'volleyT':'headerT')}</button>)}</div>
        <div role="group" aria-label={t('kicks')}>{(['free','guardedSet'] as const).map(m=><button key={m} data-mode={m} aria-pressed={hud.mode===m} disabled={lost} onClick={()=>ctl.selectHeaderMode(m)}>{t(m==='free'?'targetDrillFree':'freeKickChallengeT')}</button>)}</div>
      </div>}
      {ready&&!corner&&<div className="header-mode" data-pace={hud.mode==='free'||undefined} data-guarded={hud.guarded||undefined} role="group" aria-label={t('readDrillObjective')}><button aria-pressed={hud.mode==='free'} disabled={lost} onClick={()=>ctl.selectHeaderMode('free')}>{t(hud.guarded?'headerT':'targetDrillFree')}</button>{hud.guarded&&<button aria-pressed={hud.mode==='volley'} disabled={lost} onClick={()=>ctl.selectHeaderMode('volley')}>{t('volleyT')}</button>}<button aria-pressed={hud.mode==='target'||isGuardedSet(hud.mode)} disabled={lost} onClick={()=>ctl.selectHeaderMode(hud.guarded?(volley?'volleySet':'guardedSet'):'target')}>{t('headerChallengeT')}</button>{hud.mode==='free'&&<button type="button" className="header-pace-toggle" disabled={lost} aria-pressed={hud.freePace===1} onClick={()=>ctl.selectHeaderPace(hud.freePace===1?HEADER_PRACTICE_PACE:1)}><small>{t('next')} · {t('gameSpeed')}</small>{Math.round(100*hud.freePace)}% ↔</button>}</div>}
      {ready?(retry||review?<div className="header-serve-actions" data-three={retry&&review||undefined}>{retry&&<button type="button" className="header-retry" disabled={lost} onClick={()=>ctl.retryHeader()}>{t('rvRetry')}</button>}{review&&<button type="button" className="header-replay-button" disabled={lost} onClick={()=>ctl.startHeaderReplay()}>{t('rvReview')} · {Math.round(100*HEADER_REPLAY_RATE)}%</button>}{serve}</div>:serve):<div className="header-directions" role="group" aria-label={t(volley?'volleyCue':'headerCue')} dir="ltr">{([-1,0,1] as const).map((a,i)=><button key={a} data-primary={a===0?true:undefined} disabled={lost||hud.phase!=='cross'||struck===false} onPointerDown={e=>{if(e.isPrimary&&e.button===0)ctl.diveHeader(a);}} onClick={()=>ctl.diveHeader(a)}>{label(a)}<kbd aria-hidden="true">{i+1}{padConnected&&(a===-1?' · ←+A':a===1?' · →+A':' · A')}</kbd></button>)}</div>}</>}
    </footer>
  </main>;
}
