import { useEffect, useState } from 'react';
import { useGame } from '../app/store';
import { dailyChallenge } from '../core/daily';
import { dayOf } from '../core/economy';
import { useCtl, useT } from './hooks';

export const dailyDate = (day:number) => new Date(day*86_400_000).toISOString().slice(0,10);

export function DailyEntry() {
  const t=useT(),ctl=useCtl(),best=useGame(s=>s.settings.daily),[day,setDay]=useState(()=>dayOf(Date.now()));
  useEffect(()=>{const timer=setInterval(()=>setDay(dayOf(Date.now())),15_000);return()=>clearInterval(timer);},[]);
  const c=dailyChallenge(day);
  return <button className="line daily-entry" onClick={()=>ctl.startDaily()}>
    <b>{t('dailyChallenge')}</b>
    <span>{dailyDate(day)} · {t(c.role)} · {t('pro')}<br />{t('dailyRules')}{c.role==='keeper'&&<><br />{t('dailyKeeperRule')}</>}{best.day===day&&<><br />{t('dailyBest',{n:best.best})}</>}</span>
  </button>;
}
