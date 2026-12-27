// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import {dayOf} from '../core/economy';
import {dailyRole} from '../core/daily';
import {DEFAULTS} from '../storage/db';
import {Ctl} from './hooks';
import {DailyEntry,DailyQuickEntry} from './DailyEntry';

describe('daily challenge home shortcut',()=>{
  let root:Root,host:HTMLDivElement;
  const startDaily=vi.fn(),ctl={startDaily} as unknown as GameController;
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-27T14:59:55Z'));
    vi.clearAllMocks();useGame.getState().set({lang:'en',settings:{...DEFAULTS,tutorialDone:true}});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><DailyQuickEntry/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.useRealTimers();vi.unstubAllGlobals()});
  const button=()=>host.querySelector<HTMLButtonElement>('.daily-home')!;
  it('shows today’s role and an unplayed state and starts the daily mode without a setup step',()=>{
    expect(button().textContent).toContain('Daily PK challenge');
    expect(button().textContent).toContain(dailyRole(dayOf(Date.now()))==='keeper'?'Goalkeeper':'Shooter');
    expect(button().textContent).toContain('Not played');
    act(()=>button().click());expect(startDaily).toHaveBeenCalledTimes(1);
  });
  it('shows even a completed zero score rather than calling it unplayed',()=>{
    act(()=>useGame.getState().set({settings:{...DEFAULTS,daily:{day:dayOf(Date.now()),best:0}}}));
    expect(button().textContent).toContain('Best score: 0/5');
    expect(button().textContent).not.toContain('Not played');
  });
  it('shows the minutes to the next daily reset and updates across the actual JST boundary',()=>{
    act(()=>root.render(<Ctl.Provider value={ctl}><DailyEntry/></Ctl.Provider>));
    const timer=()=>host.querySelector('[data-daily-reset]')!;
    expect(timer().textContent).toContain('00:01');
    const day=dayOf(Date.now());
    act(()=>vi.advanceTimersByTime(15000));
    expect(dayOf(Date.now())).toBe(day+1);expect(timer().textContent).toContain('24:00');
    act(()=>vi.advanceTimersByTime(60_000));
    expect(timer().textContent).toContain('23:59');
  });
  it('refreshes the challenge and clears yesterday’s label at JST midnight',()=>{
    const day=dayOf(Date.now());
    act(()=>useGame.getState().set({settings:{...DEFAULTS,daily:{day,best:4},dailyHistory:[{day,best:4}]}}));
    expect(button().textContent).toContain('4/5');
    act(()=>vi.advanceTimersByTime(15000));
    expect(dayOf(Date.now())).toBe(day+1);
    expect(button().textContent).toContain(dailyRole(day+1)==='keeper'?'Goalkeeper':'Shooter');
    expect(button().textContent).toContain('Not played');
  });
});
