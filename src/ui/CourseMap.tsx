import { useCallback, useEffect, useRef } from 'react';
import { courseMap, GOAL_MAP, type CoursePoint } from '../core/shotMap';
import { ZONE_SIDE, ZONE_HEIGHT } from '../core/stats';
import { targetBounds, targetHit, zoneForView, type TargetZone } from '../core/targetDrill';
import type { ReadDrillResult } from '../core/readDrill';
import { ReadReview } from './ReadReview';
import type { ReleaseReport } from '../core/releaseReport';
import type { KickResult, Role } from '../core/types';
import { useMenuNav, useT } from './hooks';
import './course-map.css';

type Kind='aim'|'crossing'|'dive';
const format=(p:CoursePoint)=>`${p.screen.x>0?'+':''}${p.screen.x.toFixed(2)} / ${p.screen.y.toFixed(2)} m`;
function Marker({point,kind}:{point:CoursePoint;kind:Kind}) {
  const {x,y}=point.svg;
  return <g data-kind={kind} data-clipped={point.clipped?'':undefined} transform={`translate(${x} ${y})`}>
    {kind==='aim'?<circle r="5.8" fill="none" stroke="currentColor" strokeWidth="2.5"/>:kind==='crossing'?<circle r="4" fill="currentColor" stroke="#0c1423" strokeWidth="1"/>:<path d="M-5 0H5M0 -5V5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>}
  </g>;
}

function ReleaseFeedback({release}:{release:ReleaseReport|null}) {
  const t=useT();
  return <section className="release-analysis" aria-label={t('releaseReportT')}>
    <h3>{t('releaseReportT')}</h3>{release?<><dl><div><dt>{t('releaseBefore',{n:release.beforeContactMs})}</dt><dd>{t('releaseIdeal',{n:release.idealBeforeContactMs})}</dd></div>
      <div><dt>{t('releaseLimit',{n:release.lateWindowMs})}</dt><dd data-penalty={release.penalty}>{t(release.penalty?'releasePenalty':'releaseNoPenalty')}</dd></div></dl></>:<p>{t('releaseNoInput')}</p>}
  </section>;
}
export function CourseMap({result,role,release,targetZone,keeperZone,read}:{result:KickResult;role:Role;release?:ReleaseReport|null;targetZone?:TargetZone;keeperZone?:TargetZone;read?:ReadDrillResult}) {
  const t=useT(), {aim,crossing,dive,gap,diveAimGap}=courseMap(result,role);
  const {cx,floor,scale,half,heightM,width,height}=GOAL_MAP,left=cx-half*scale,right=cx+half*scale,top=floor-heightM*scale;
  const zone=role==='shooter'?targetZone:undefined,keeperArea=role==='keeper'?keeperZone:undefined;
  const screenZone=keeperArea!==undefined?zoneForView(keeperArea,'keeper'):zone,bounds=screenZone===undefined?null:targetBounds(screenZone);
  const hit=zone!==undefined&&targetHit(result,zone), gridY=floor-ZONE_HEIGHT*scale;
  return <>
    <svg className="course-pitch" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <rect x={left} y={top} width={right-left} height={floor-top} fill="#17273a" stroke="#d7e3ec" strokeWidth="2"/>
      {bounds&&<rect data-target-zone={zone} data-keeper-zone={keeperArea} className="course-target-box" x={cx+bounds.left*scale} y={floor-bounds.top*scale} width={(bounds.right-bounds.left)*scale} height={(bounds.top-bounds.bottom)*scale}/>}
      <path data-zone-grid="" d={`M${cx-ZONE_SIDE*scale} ${top}V${floor}M${cx+ZONE_SIDE*scale} ${top}V${floor}M${left} ${gridY}H${right}`} stroke="#718396" strokeDasharray="3 4" opacity=".65" fill="none"/>
      {aim&&crossing&&!aim.clipped&&!crossing.clipped&&<line x1={aim.svg.x} y1={aim.svg.y} x2={crossing.svg.x} y2={crossing.svg.y} stroke="#c8d6e1" strokeDasharray="3 3"/>}
      {diveAimGap!==null&&aim&&dive&&!aim.clipped&&!dive.clipped&&<line data-dive-aim-line="" x1={aim.svg.x} y1={aim.svg.y} x2={dive.svg.x} y2={dive.svg.y} stroke="#68c9ff" strokeWidth="1.5" strokeDasharray="6 3"/>}
      {aim&&<Marker point={aim} kind="aim"/>}{dive&&<Marker point={dive} kind="dive"/>}{crossing&&<Marker point={crossing} kind="crossing"/>}
    </svg>
    {zone!==undefined&&<p className="course-target" data-hit={hit}>{t('targetDrillAim',{z:t(`z${zone}`)})} · <b>{t(hit?'targetDrillHit':'targetDrillMiss')}</b></p>}
    {keeperArea!==undefined&&screenZone!==undefined&&<p className="course-keeper-target">{t('targetDrillAim',{z:t(`z${screenZone}`)})}</p>}
    <dl className="course-legend">
      <div><dt><i data-kind="aim" aria-hidden="true"/>{t('courseAim')}</dt><dd>{aim?format(aim):t('courseNone')}</dd></div>
      <div><dt><i data-kind="crossing" aria-hidden="true"/>{t('courseCross')}</dt><dd>{crossing?format(crossing):t('courseNoCross')}</dd></div>
      <div><dt><i data-kind="dive" aria-hidden="true"/>{t('courseDive')}</dt><dd>{dive?format(dive):t('courseNone')}</dd></div>
    </dl>
    {gap!==null&&<p className="course-gap">{t('courseGap',{n:gap.toFixed(2)})}</p>}
    {diveAimGap!==null&&<p className="course-dive-gap">{t('courseAim')} ↔ {t('courseDive')}: <strong>{diveAimGap.toFixed(2)} m</strong></p>}
    <p className="course-note">{t('courseAxes')}</p>
    {role==='shooter'&&release!==undefined&&<ReleaseFeedback release={release}/>}
    {role==='keeper'&&read&&<ReadReview result={read}/>}
  </>;
}

function CourseDialog({onClose,result,role,release,targetZone,keeperZone,read}:{onClose:()=>void;result:KickResult;role:Role;release?:ReleaseReport|null;targetZone?:TargetZone;keeperZone?:TargetZone;read?:ReadDrillResult}) {
  const t=useT(),ref=useRef<HTMLDialogElement>(null);
  useMenuNav(true,onClose,ref);
  useEffect(()=>{
    const el=ref.current;
    if(!el)return;
    if(typeof el.showModal==='function') el.showModal(); else el.setAttribute('open','');
    return ()=>{if(el.open&&typeof el.close==='function')el.close();};
  },[]);
  return <dialog className="course-dialog" ref={ref} aria-label={t('courseMap')} data-menu data-menu-modal onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}} onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{t('courseMap')}</h2><button className="back" autoFocus data-primary onClick={onClose}>{t('close')}</button></header>
    <CourseMap result={result} role={role} release={release} targetZone={targetZone} keeperZone={keeperZone} read={read}/>
  </dialog>;
}

export function PracticeCourseButton({result,role,release,targetZone,keeperZone,read,open,onOpenChange}:{result:KickResult;role:Role;release?:ReleaseReport|null;targetZone?:TargetZone;keeperZone?:TargetZone;read?:ReadDrillResult;open:boolean;onOpenChange:(value:boolean)=>void}) {
  const t=useT(),close=useCallback(()=>onOpenChange(false),[onOpenChange]);
  return <><button className="course-open" onClick={()=>onOpenChange(true)}>{t('courseMap')}</button>{open&&<CourseDialog onClose={close} result={result} role={role} release={release} targetZone={targetZone} keeperZone={keeperZone} read={read}/>}</>;
}
