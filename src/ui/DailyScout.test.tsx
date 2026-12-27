// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import {dailyChallenge} from '../core/daily';
import {dayOf} from '../core/economy';
import {goalieProfile,takerProfile} from '../core/cards';
import {cardText} from '../i18n';
import {DEFAULTS} from '../storage/db';
import {DailyEntry} from './DailyEntry';
import {Ctl} from './hooks';

describe('daily opponent scouting',()=>{
  let root:Root,host:HTMLDivElement;
  const startDaily=vi.fn(),startDailyArchive=vi.fn(),ctl={startDaily,startDailyArchive} as unknown as GameController;
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T14:59:55Z'));
    vi.clearAllMocks();useGame.getState().set({lang:'en',settings:{...DEFAULTS,tutorialDone:true}});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><DailyEntry/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.useRealTimers();vi.unstubAllGlobals()});
  const scout=()=>host.querySelector<HTMLDetailsElement>('.daily-scout')!;
  const verify=()=>{
    const c=dailyChallenge(dayOf(Date.now())),profiles=c.role==='shooter'?c.keepers.map(goalieProfile):c.takers.map(takerProfile);
    const rows=[...scout().querySelectorAll<HTMLElement>('li')];
    expect(rows.map(row=>row.dataset.rival)).toEqual(profiles.map(p=>p.id));
    rows.forEach((row,i)=>{
      const p=profiles[i]!;
      expect(row.textContent).toContain(cardText('en',p,'name'));
      expect(row.textContent).toContain(cardText('en',p,'hint'));
    });
  };
  it('previews the exact opponents in kick order without starting or changing a challenge',()=>{
    expect(scout()).not.toBeNull();
    expect(scout().open).toBe(false);
    verify();
    act(()=>{scout().open=true});
    expect(startDaily).not.toHaveBeenCalled();expect(startDailyArchive).not.toHaveBeenCalled();
    expect(useGame.getState().settings).toEqual({...DEFAULTS,tutorialDone:true});
  });
  it('updates the lineup on the next JST day and resets the expanded preview',()=>{
    expect(scout()).not.toBeNull();
    verify();
    act(()=>{scout().open=true});
    act(()=>vi.advanceTimersByTime(15000));
    expect(scout().open).toBe(false);
    verify();
  });
});
