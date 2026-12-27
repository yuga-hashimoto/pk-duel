import { DAILY_KICKS, sanitizeDailyBest, type DailyBest } from './daily';
import { sanitizeDailyHistory, WEEK_DAYS, type DailyHistory } from './dailyHistory';

export interface DailyStreak {day:number;current:number;best:number}
export const EMPTY_DAILY_STREAK:DailyStreak={day:-1,current:0,best:0};

/** Recover only the days actually recorded in a legacy seven-day history. */
function derive(latest:DailyBest,history:DailyHistory):DailyStreak {
  const days=sanitizeDailyHistory(history,latest);
  let day=-1,current=0,best=0;
  for(const row of days){
    current=row.day===day+1?current+1:1;day=row.day;best=Math.max(best,current);
  }
  return {day,current,best};
}

/** Preserve longer valid streaks; a known gap within the retained window is authoritative. */
export function sanitizeDailyStreak(raw:unknown,latest:DailyBest,history:DailyHistory):DailyStreak {
  const base=derive(sanitizeDailyBest(latest),history);
  if(base.day<0||!raw||typeof raw!=='object')return base;
  const r=raw as Partial<DailyStreak>;
  if(r.day!==base.day||!Number.isSafeInteger(r.current)||!Number.isSafeInteger(r.best))return base;
  const current=r.current!,best=r.best!;
  if(current<base.current||Math.min(current,WEEK_DAYS)!==base.current||best<Math.max(current,base.best)||best>base.day+1)return base;
  return {day:base.day,current,best};
}

/** A complete challenge counts once even with zero goals or saves. A backwards clock does not modify history. */
export function dailyStreakAfter(previous:DailyStreak,latest:DailyBest,history:DailyHistory,day:number,results:readonly boolean[]):DailyStreak {
  const p=sanitizeDailyStreak(previous,latest,history);
  if(results.length!==DAILY_KICKS||!Number.isSafeInteger(day)||day<0||day>1e6||day<=p.day)return p;
  const current=day===p.day+1?p.current+1:1;
  return {day,current,best:Math.max(p.best,current)};
}

/** Yesterday's streak remains alive until today ends; future dates never imply today's completion. */
export function activeDailyStreak(streak:DailyStreak,today:number):number {
  return streak.day>=0&&(streak.day===today||streak.day===today-1)?streak.current:0;
}
