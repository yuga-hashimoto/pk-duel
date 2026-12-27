import 'fake-indexeddb/auto';
import { expect,it } from 'vitest';
import { EMPTY_DAILY } from './daily';
import { dailyHistoryAfter } from './dailyHistory';
import { activeDailyStreak, dailyStreakAfter, EMPTY_DAILY_STREAK, sanitizeDailyStreak } from './dailyStreak';
import { DEFAULTS,sanitize,Storage } from '../storage/db';

const complete=[false,false,false,false,false];
it('counts completed zero-score days, but not same-day repeats, incomplete or backwards-clock attempts',()=>{
  const first=dailyStreakAfter(EMPTY_DAILY_STREAK,EMPTY_DAILY,[],100,complete);
  expect(first).toEqual({day:100,current:1,best:1});
  const latest={day:100,best:0},history=[latest];
  expect(dailyStreakAfter(first,latest,history,100,complete)).toEqual(first);
  expect(dailyStreakAfter(first,latest,history,99,complete)).toEqual(first);
  expect(dailyStreakAfter(first,latest,history,101,complete.slice(0,4))).toEqual(first);
  expect(dailyStreakAfter(first,latest,history,101,complete)).toEqual({day:101,current:2,best:2});
});
it('keeps a full streak beyond the seven-day history and preserves personal best through a gap',()=>{
  let streak=EMPTY_DAILY_STREAK,latest=EMPTY_DAILY,history:ReturnType<typeof dailyHistoryAfter>=[];
  for(let day=100;day<111;day++){
    streak=dailyStreakAfter(streak,latest,history,day,complete);
    history=dailyHistoryAfter(history,latest,day,complete);latest={day,best:0};
    streak=sanitizeDailyStreak(streak,latest,history);
  }
  expect(streak).toEqual({day:110,current:11,best:11});
  expect(history).toHaveLength(7);
  expect(activeDailyStreak(streak,110)).toBe(11);
  expect(activeDailyStreak(streak,111)).toBe(11);
  expect(activeDailyStreak(streak,112)).toBe(0);
  expect(activeDailyStreak(streak,109)).toBe(0);
  expect(dailyStreakAfter(streak,latest,history,112,complete)).toEqual({day:112,current:1,best:11});
});
it('migrates only evidenced days and rejects inconsistent stored streaks',()=>{
  const latest={day:100,best:0},history=[{day:95,best:1},{day:96,best:0},{day:98,best:3},{day:99,best:2},latest];
  const expected={day:100,current:3,best:3};
  expect(sanitizeDailyStreak(undefined,latest,history)).toEqual(expected);
  expect(sanitizeDailyStreak({day:100,current:20,best:20},latest,history)).toEqual(expected);
  expect(sanitizeDailyStreak({day:100,current:3,best:12},latest,history)).toEqual({day:100,current:3,best:12});
  expect(sanitizeDailyStreak({day:101,current:3,best:12},latest,history)).toEqual(expected);
  expect(sanitize({daily:latest,dailyHistory:history}).dailyStreak).toEqual(expected);
  expect(sanitize(null).dailyStreak).toEqual(EMPTY_DAILY_STREAK);
});
it('persists the best streak independently of ordinary records and score',async()=>{
  const latest={day:100,best:0},history=[latest],streak={day:100,current:1,best:12};
  const a=await Storage.open('daily-streak-test');
  await a.saveSettings({...DEFAULTS,daily:latest,dailyHistory:history,dailyStreak:streak});a.close();
  const b=await Storage.open('daily-streak-test');expect((await b.loadSettings()).dailyStreak).toEqual(streak);
  expect(b.all()).toHaveLength(0);b.close();
});
