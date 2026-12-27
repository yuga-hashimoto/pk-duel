import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';
import {dayOf} from '../core/economy';
import {dailyRole,isDailyArchiveDay} from '../core/daily';
import {DEFAULTS} from '../storage/db';

afterEach(()=>vi.useRealTimers());
it('only launches the preceding six calendar days with an explicitly unscored archive flag',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-27T15:00:00Z'));
  const today=dayOf(Date.now()),c=Object.create(GameController.prototype) as GameController,startMatch=vi.fn();
  Object.assign(c,{startMatch});
  for(const day of [today,today+1,today-7,NaN,today-.5,-1]){expect(isDailyArchiveDay(day,today)).toBe(false);c.startDailyArchive(day);}
  expect(startMatch).not.toHaveBeenCalled();
  for(const day of [today-6,today-1]){expect(isDailyArchiveDay(day,today)).toBe(true);c.startDailyArchive(day);}
  expect(startMatch).toHaveBeenCalledTimes(2);
  expect(startMatch).toHaveBeenLastCalledWith({mode:dailyRole(today-1),difficulty:'pro',opponent:null,daily:today-1,dailyArchive:true});
});
it('completes a past challenge without modifying daily best, history, streak or normal records',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const saveSettings=vi.fn(),demo=vi.fn();
  const settings={...DEFAULTS,daily:{day:100,best:4},dailyHistory:[{day:99,best:2},{day:100,best:4}],dailyStreak:{day:100,current:2,best:2}};
  useGame.getState().set({screen:'play',settings});
  const flow={kind:'match',cfg:{mode:'keeper',difficulty:'pro',opponent:null,daily:99,dailyArchive:true},shootout:null,kicks:[true,true,false,true,true].map(success=>({success}))};
  Object.assign(c,{flow,saveSettings,demo,audio:{setSlow:vi.fn()},finalWhistle:vi.fn(),advance:undefined});
  (GameController.prototype as unknown as {advance():void}).advance.call(c);
  expect(saveSettings).not.toHaveBeenCalled();expect(demo).toHaveBeenCalled();
  expect(useGame.getState()).toMatchObject({screen:'result',settings,result:{daily:{day:99,archive:true,best:4},you:[true,true,false,true,true]}});
});
