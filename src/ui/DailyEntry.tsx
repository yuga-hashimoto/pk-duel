import { useEffect, useState } from 'react';
import { useGame } from '../app/store';
import { dailyChallenge, dailyRole, type DailyChallenge } from '../core/daily';
import { dailyWeek } from '../core/dailyHistory';
import { activeDailyStreak } from '../core/dailyStreak';
import { dayEnd,dayOf } from '../core/economy';
import { goalieProfile,takerProfile } from '../core/cards';
import { cardText } from '../i18n';
import { useCtl, useT } from './hooks';

export const dailyDate = (day:number) => new Date(day*86_400_000).toISOString().slice(0,10);

const minuteOf=(now:number)=>Math.floor(now/60_000)*60_000;
function useDailySnapshot(read:(now:number)=>number):number {
  const [value,setValue]=useState(()=>read(Date.now()));
  useEffect(()=>{
    const refresh=()=>setValue(read(Date.now())),timer=setInterval(refresh,15_000);
    document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);};
  },[read]);
  return value;
}

/** A one-tap, offline-capable entry for returning players, without a setup menu. */
export function DailyQuickEntry() {
  const t=useT(),ctl=useCtl(),day=useDailySnapshot(dayOf),latest=useGame(s=>s.settings.daily),history=useGame(s=>s.settings.dailyHistory),streak=useGame(s=>s.settings.dailyStreak);
  const current=activeDailyStreak(streak,day);
  const best=latest.day===day?latest.best:history.find(d=>d.day===day)?.best??null;
  return <button className="line daily-home" onClick={()=>ctl.startDaily()}>
    <b>{t('dailyChallenge')}</b><span>{t(dailyRole(day))} · {best===null?t('dailyNotPlayed'):t('dailyBest',{n:best})}{current>0&&<><br />{t('dailyStreakNow',{n:current})}</>}</span>
  </button>;
}

/** The actual fixed CPU lineup for today, in the order it appears. No shot or seed is revealed. */
function DailyScout({challenge:c}:{challenge:DailyChallenge}) {
  const t=useT(),lang=useGame(s=>s.lang);
  const profiles=c.role==='shooter'?c.keepers.map(goalieProfile):c.takers.map(takerProfile);
  return <details className="daily-scout">
    <summary>{t('opponent')} · {t('scouting')}</summary>
    <ol>{profiles.map((p,i)=><li key={i} data-rival={p.id}>
      <span className="daily-scout-number" aria-label={t('kickN',{n:i+1})}>{i+1}</span>
      <div><b>{cardText(lang,p,'name')}</b><small>{cardText(lang,p,'hint')}</small></div>
    </li>)}</ol>
  </details>;
}

export function DailyEntry() {
  const t=useT(),ctl=useCtl(),best=useGame(s=>s.settings.daily),history=useGame(s=>s.settings.dailyHistory),streak=useGame(s=>s.settings.dailyStreak),now=useDailySnapshot(minuteOf),day=dayOf(now);
  // Same JST boundary as actual challenge selection. Round up to a minute
  // so the last seconds never show an already expired timer.
  const left=Math.ceil((dayEnd(now)-now)/60_000),remaining=`${String(Math.floor(left/60)).padStart(2,'0')}:${String(left%60).padStart(2,'0')}`;
  const c=dailyChallenge(day), week=dailyWeek(history,day), completed=week.filter(d=>d.best!==null).length;
  return <section className="daily-block"><button className="line daily-entry" onClick={()=>ctl.startDaily()}>
    <b>{t('dailyChallenge')}</b>
    <span>{dailyDate(day)} · {t(c.role)} · {t('pro')}<br />{t('dailyRules')}{c.role==='keeper'&&<><br />{t('dailyKeeperRule')}</>}{best.day===day&&<><br />{t('dailyBest',{n:best.best})}</>}<br/><span data-daily-reset>{t('dailyResetIn',{time:remaining})}</span></span>
  </button>
    <DailyScout key={day} challenge={c}/>
    <div className="daily-week" role="group" aria-label={t('dailyWeek')}>
      <header><b>{t('dailyWeek')}</b><span>{t('dailyWeekProgress',{n:completed})}</span></header>
      <div className="daily-streak"><b data-current>{t('dailyStreakNow',{n:activeDailyStreak(streak,day)})}</b><span data-best>{t('dailyStreakBest',{n:streak.best})}</span></div>
      <p className="note daily-archive-note">{t('dailyArchiveD')}</p>
      <ol>{week.map(d=>{
        const label=`${dailyDate(d.day)} · ${t(d.role)} · ${d.best===null?t('dailyNotPlayed'):t('dailyBest',{n:d.best})}`;
        const tile=<><small>{dailyDate(d.day).slice(5).replace('-', '/')}</small><span aria-hidden="true">{d.role==='shooter'?'⚽':'🧤'}</span><b>{d.best===null?'–':`${d.best}/5`}</b></>;
        return <li key={d.day} data-day={d.day} data-today={d.day===day} data-complete={d.best!==null} aria-label={label}>
          {d.day<day&&d.day>=0?<button className="daily-archive" aria-label={`${t('dailyArchive')} · ${label}`} onClick={()=>ctl.startDailyArchive(d.day)}>{tile}</button>:tile}
        </li>;
      })}</ol>
    </div>
  </section>;
}

/** A past attempt is practice, but its historical best remains a useful benchmark. */
export function DailyArchiveResult({day}:{day:number}){
  const t=useT(),latest=useGame(s=>s.settings.daily),history=useGame(s=>s.settings.dailyHistory);
  const best=latest.day===day?latest.best:history.find(row=>row.day===day)?.best??null;
  return <>
    {best!==null&&<p className="res-medal daily-archive-best">{t('dailyBest',{n:best})}</p>}
    <p className="note daily-archive-result">{t('dailyArchiveD')}</p>
  </>;
}
