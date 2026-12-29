import {useCallback,useEffect,useRef,useState} from 'react';
import {FREE_KICK_DEFAULT,FREE_KICK_POSITIONS,type FreeKickSelection,type FreeKickPosition} from '../core/freeKickDrill';
import {FREE_KICK_IDEAL_MS,FREE_KICK_TIMING_MARKS,freeKickTimingProgress} from '../core/freeKickTiming';
import {FREE_KICK_CHALLENGE_KICKS,nextFreeKickPosition} from '../core/freeKickChallenge';
import {useGame} from '../app/store';
import {useCtl,useMenuNav,useT} from './hooks';
import {ReplayScrubber} from './ReplayScrubber';
import {HEADER_REPLAY_RATE} from '../app/headerReplay';
import './free-kick-practice.css';

export function FreeKickPractice(){
  const t=useT(),ctl=useCtl(),h=useGame(s=>s.freeKickHud),timeline=useGame(s=>s.freeKickTimeline),lost=useGame(s=>s.graphicsLost),best=useGame(s=>s.settings.freeKickBest),persistent=useGame(s=>s.persistent),ref=useRef<HTMLElement>(null);
  const [selection,setSelection]=useState<FreeKickSelection>({...FREE_KICK_DEFAULT});
  const back=useCallback(()=>{if(useGame.getState().freeKickHud?.replaying)ctl.stopFreeKickReplay();else ctl.exitFreeKickPractice();},[ctl]);
  const padConfirm=useCallback(()=>{const phase=useGame.getState().freeKickHud?.phase;if(phase==='runup'){ctl.releaseFreeKick();return true;}return phase==='flight';},[ctl]);
  useMenuNav(true,back,ref,padConfirm);
  const phase=h?.phase,replaying=!!h?.replaying,wasReplay=useRef(false);
  useEffect(()=>{
    if(phase==='ready'||phase==='result'||h?.armed){
      const selector=wasReplay.current&&!replaying?'.fk-review-button':'[data-primary]';
      (ref.current?.querySelector<HTMLButtonElement>(selector)??ref.current?.querySelector<HTMLButtonElement>('[data-primary]'))?.focus();
    }
    wasReplay.current=replaying;
  },[phase,h?.armed,replaying]);
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.code==='Space'||e.code==='Enter')&&useGame.getState().freeKickHud?.phase==='runup'){e.preventDefault();if(!e.repeat)ctl.releaseFreeKick();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[ctl]);
  const aiming=!!h&&!lost&&!h.replaying&&(h.phase==='ready'||h.phase==='result'&&h.mode==='free')
    &&!(h.mode==='challenge'&&(h.challenge?.attempts??0)>=FREE_KICK_CHALLENGE_KICKS);
  useEffect(()=>{ctl.previewFreeKickAim(aiming?selection:null);},[ctl,aiming,selection,h?.position]);
  if(!h)return null;
  const keyMoment=ctl.freeKickReviewMoment;
  const ready=h.phase==='ready'||h.phase==='result',review=ready&&ctl.canReviewFreeKick;
  const setup=FREE_KICK_POSITIONS[h.position],run=h.mode==='challenge'?h.challenge:null,complete=!!run&&run.attempts>=FREE_KICK_CHALLENGE_KICKS;
  const advancing=!!run&&(h.phase==='result'||complete),next=run&&nextFreeKickPosition(run);
  const positionLabel=(position:FreeKickPosition)=>FREE_KICK_POSITIONS[position].distance+' m '+t(position==='center'?'headerCenter':position);
  const label=(side:-1|0|1)=>t(side===-1?'left':side===1?'right':'headerCenter');
  const progress=freeKickTimingProgress(h.time);
  return <main className="free-kick-practice" data-menu ref={ref}>
    <header><button className="back" onClick={back}>{t('back')}</button><div><h2>{t('freeKickT')}</h2><small>{setup.distance} m · {t(h.position==='center'?'headerCenter':h.position)} · {t('practice')}</small></div><strong>{t('goals')} {run?.goals??h.goals}/{run?.attempts??h.attempts}
      {run&&<span className="fk-challenge-progress" role="group" aria-label={t('kicks')} dir="ltr">{Array.from({length:FREE_KICK_CHALLENGE_KICKS},(_,i)=>{
        const result=run.history[i],grade=result===undefined?'pending':result==='goal'?'hit':'miss',description=result===undefined?t('kickPending'):t(result);
        return <span key={i} data-grade={grade} role="img" aria-label={t('kickN',{n:i+1})+' · '+description} title={description}>{grade==='hit'?'✓':grade==='miss'?'×':'–'}</span>;
      })}</span>}</strong>
      {ready&&!replaying&&<div className="fk-mode-row" data-challenge={!!run||undefined}>
        {run?<button type="button" className="fk-mode-button" disabled={lost} aria-pressed={false} onClick={()=>ctl.selectFreeKickMode('free')}>{t('targetDrillFree')}</button>:<div className="fk-positions" role="group" aria-label={t('freeKickT')} dir="ltr">
          {(['left','center','right'] as const).map(position=><button key={position} aria-pressed={h.position===position} disabled={lost} onClick={()=>ctl.selectFreeKickPosition(position)}>{positionLabel(position)}</button>)}
        </div>}
        <button type="button" className="fk-mode-button" aria-pressed={!!run} disabled={lost} onClick={()=>ctl.selectFreeKickMode('challenge')}>{t('freeKickChallengeT')}</button>
      </div>}
    </header>
    <footer>
      {replaying?<><p role="status">{t('rvReview')} · {t('gameSpeed')} {Math.round(100*HEADER_REPLAY_RATE)}%{h.replayPaused&&<> · {t('rvStop')}</>}{timeline&&<> · {t('rvTime',{n:`${Math.round(timeline.current*1000)} ms`})}</>}</p>
        {timeline&&<ReplayScrubber timeline={timeline} compact label={t('rvTime',{n:'(ms)'})} seek={v=>ctl.seekFreeKickReplay(v)}/>}
        <div className="fk-review-actions" data-input={ctl.canJumpFreeKickInput||undefined}>
          <button onClick={()=>ctl.toggleFreeKickReplayPause()}>{t(h.replayPaused?'rvPlay':'rvStop')}</button>
          {ctl.canJumpFreeKickInput&&<button onClick={()=>ctl.jumpFreeKickInput()}>{t('rvOwnDecision')}</button>}
          {ctl.canJumpFreeKickStrike&&<button onClick={()=>ctl.jumpFreeKickStrike()}>{t('rvStrike')}</button>}
          {keyMoment&&<button className="fk-key-moment" data-kind={keyMoment.kind} onClick={()=>ctl.jumpFreeKickMoment()}>{t(keyMoment.kind==='wall'?'freeKickWall':'finished')}</button>}
          <button className="fk-replay-stop" data-primary onClick={()=>ctl.stopFreeKickReplay()}>{t('back')} · {t('finished')}</button>
        </div></>:ready?<><p>{complete&&<><b>{t('headerChallengeComplete')} · {run!.goals}/{FREE_KICK_CHALLENGE_KICKS}</b><br/></>}{h.result?<><b>{t(h.result.outcome)}</b>{h.result.wall&&<> · {t('freeKickWall')}</>}{<> · {t('speed',{n:h.result.speed})}</>}{h.result.timingMs===null?<> · {t('releaseNoInput')}</>:<> · {t('releaseBefore',{n:h.result.timingMs})}</>}</>:complete?null:t('freeKickD')}{h.result&&<small className="fk-timing-feedback" data-timing={h.result.timingGrade}>{t('releaseIdeal',{n:FREE_KICK_IDEAL_MS})}{h.result.timingGrade!=='none'&&<> · {t(h.result.timingGrade==='penalty'?'releasePenalty':'releaseNoPenalty')}</>}</small>}{run&&best!==null&&<small className="fk-personal-best">{t('dailyBest',{n:best})}</small>}{run&&best!==null&&!persistent&&<small className="warn" role="alert">{t('notSaved')}</small>}</p>
        {!advancing&&<><div className="fk-target" role="group" aria-label={t('courseAim')} dir="ltr">
          {(['high','low'] as const).flatMap(height=>([-1,0,1] as const).map(lane=><button key={height+lane} aria-label={t(height)+' '+label(lane)} aria-pressed={selection.lane===lane&&selection.height===height} disabled={lost} onClick={()=>setSelection(s=>({...s,lane,height}))}><span>{t(height)}</span> {label(lane)}</button>))}
        </div>
        <label className="fk-power">{t('freeKickPower')} <output aria-hidden="true">{Math.round(selection.power*100)}%</output><input aria-label={t('freeKickPower')} type="range" min="0" max="100" step="5" value={Math.round(selection.power*100)} disabled={lost} onChange={e=>{const power=Number(e.currentTarget.value)/100;setSelection(s=>({...s,power}));}}/></label>
        <div className="fk-curve" role="group" aria-label={t('freeKickCurve')} dir="ltr">
          {([-1,0,1,'knuckle'] as const).map(curve=><button key={curve} aria-pressed={selection.curve===curve} disabled={lost} onClick={()=>setSelection(s=>({...s,curve}))}>{curve==='knuckle'?t('k_knuckle'):curve===0?t('g_inside'):(curve===-1?'↶ ':'↷ ')+t(curve===-1?'left':'right')}</button>)}
        </div></>}
        <div className="fk-ready-actions" data-review={review||undefined}>
          {review&&<button className="fk-review-button" disabled={lost} onClick={()=>ctl.startFreeKickReplay()}>{t('rvReview')} · {Math.round(100*HEADER_REPLAY_RATE)}%</button>}
          <button className="big" data-primary disabled={lost} onClick={()=>advancing?ctl.advanceFreeKickChallenge():ctl.beginFreeKick(selection)}><b>{complete?t('again'):advancing?`${t('next')}${next?' · '+positionLabel(next):''}`:t('runUpT')}</b></button>
        </div>
      </>:<>
        <p role="status">{h.phase==='flight'?t('freeKickShoot'):h.released?t('freeKickShoot'):t('freeKickRelease')}</p>
        {h.phase==='runup'&&<><div className="fk-timing" role="meter" aria-label={t('freeKickRelease')+' · '+t('releaseIdeal',{n:FREE_KICK_IDEAL_MS})} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress*100)}><span style={{left:FREE_KICK_TIMING_MARKS.start*100+'%',width:(FREE_KICK_TIMING_MARKS.end-FREE_KICK_TIMING_MARKS.start)*100+'%'}}/><b aria-hidden="true" className="fk-ideal-mark" style={{left:FREE_KICK_TIMING_MARKS.ideal*100+'%'}}/><i style={{left:progress*100+'%'}}/></div>
          <button className="big fk-shoot" data-primary data-armed={h.armed} disabled={lost||!h.armed||h.released} onPointerDown={e=>{if(e.isPrimary&&e.button===0)ctl.releaseFreeKick();}} onClick={()=>ctl.releaseFreeKick()}><b>{t('freeKickShoot')}</b></button></>}
      </>}
    </footer>
  </main>;
}
