import { KEEPERS, SHOOTERS } from './roster';
import type { Outcome, Role } from './types';

export const DAILY_KICKS = 5;
/** Past entries in the rolling seven-day calendar are replayable as practice only. */
export const isDailyArchiveDay=(day:number,today:number):boolean=>Number.isSafeInteger(day)&&day>=0&&day<today&&day>=today-6;
export const dailyRole = (day: number): Role => day % 2 === 0 ? 'shooter' : 'keeper';
export interface DailyChallenge { day:number; role:Role; seeds:readonly number[]; keepers:readonly string[]; takers:readonly string[] }
export interface DailyBest { day:number; best:number }
export const EMPTY_DAILY: DailyBest = {day:-1,best:0};

/** Same JST day, same five opponents and seeds, regardless of account or prior play. */
export function dailyChallenge(day:number):DailyChallenge {
  const lineup = (players: readonly {id:string}[]) => Array.from({length:DAILY_KICKS},(_,i)=>players[(day+i)%players.length]!.id);
  return {
    day, role: dailyRole(day),
    seeds:Array.from({length:DAILY_KICKS},(_,i)=>(Math.imul(day,0x9e3779b1)^Math.imul(i+1,0x85ebca6b))>>>0),
    keepers:lineup(KEEPERS),takers:lineup(SHOOTERS),
  };
}
export function dailyBestAfter(previous:DailyBest,day:number,results:readonly boolean[]):DailyBest {
  if(results.length!==DAILY_KICKS || day<previous.day)return previous;
  const score=results.filter(Boolean).length;
  return {day,best:day===previous.day?Math.max(previous.best,score):score};
}
export function sanitizeDailyBest(raw:unknown):DailyBest {
  const r=raw as Partial<DailyBest>|null;
  return r && Number.isSafeInteger(r.day) && r.day!>=0 && r.day!<=1e6 && Number.isInteger(r.best) && r.best!>=0 && r.best!<=DAILY_KICKS
    ? {day:r.day!,best:r.best!}:EMPTY_DAILY;
}

export function dailySuccess(role:Role,outcome:Outcome):boolean { return role==='keeper'?outcome!=='goal':outcome==='goal'; }
