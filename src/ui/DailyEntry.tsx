import { useEffect, useState } from 'react';
import { useGame } from '../app/store';
import { dailyChallenge } from '../core/daily';
import { dailyWeek } from '../core/dailyHistory';
import { dayOf } from '../core/economy';
import { useCtl, useT } from './hooks';

export const dailyDate = (day:number) => new Date(day*86_400_000).toISOString().slice(0,10);

export function DailyEntry() {
  const t=useT(),ctl=useCtl(),best=useGame(s=>s.settings.daily),history=useGame(s=>s.settings.dailyHistory),[day,setDay]=useState(()=>dayOf(Date.now()));
  useEffect(()=>{const timer=setInterval(()=>setDay(dayOf(Date.now())),15_000);return()=>clearInterval(timer);},[]);
  const c=dailyChallenge(day), week=dailyWeek(history,day), completed=week.filter(d=>d.best!==null).length;
  return <section className="daily-block"><button className="line daily-entry" onClick={()=>ctl.startDaily()}>
    <b>{t('dailyChallenge')}</b>
    <span>{dailyDate(day)} · {t(c.role)} · {t('pro')}<br />{t('dailyRules')}{c.role==='keeper'&&<><br />{t('dailyKeeperRule')}</>}{best.day===day&&<><br />{t('dailyBest',{n:best.best})}</>}</span>
  </button>
    <div className="daily-week" role="group" aria-label={t('dailyWeek')}>
      <header><b>{t('dailyWeek')}</b><span>{t('dailyWeekProgress',{n:completed})}</span></header>
      <ol>{week.map(d=><li key={d.day} data-day={d.day} data-today={d.day===day} data-complete={d.best!==null} aria-label={`${dailyDate(d.day)} · ${t(d.role)} · ${d.best===null?t('dailyNotPlayed'):t('dailyBest',{n:d.best})}`}>
        <small>{dailyDate(d.day).slice(5).replace('-', '/')}</small><span aria-hidden="true">{d.role==='shooter'?'⚽':'🧤'}</span><b>{d.best===null?'–':`${d.best}/5`}</b>
      </li>)}</ol>
    </div>
  </section>;
}
