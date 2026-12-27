// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {Ctl} from './hooks';
import {Stats} from './Reports';
import {NEWCOMER,useClub} from '../app/club';
import {STARTERS,membersOf} from '../core/cards';
import {cpuPool} from '../core/cpu';
import {useGame} from '../app/store';
import type {GameController} from '../app/controller';
import type {KickRecord} from '../core/types';
import {DEFAULTS} from '../storage/db';

it('shows read form only for keeper, separates a correct conceded shot from a late save and opens the selected difficulty drill',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const squad={...STARTERS,takers:['aoi',...STARTERS.takers.slice(1)]};
  useClub.getState().set({profile:{...NEWCOMER,squad,owned:{...NEWCOMER.owned,aoi:1}}});
  const startPractice=vi.fn(),ctl={startPractice} as unknown as GameController;
  const kick:KickRecord={at:0,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:false,outcome:'goal',target:{x:2,y:1},crossing:{x:-2,y:1},speed:20,keeperTarget:{x:2,y:1},keeperCommitAt:-.1,shooterLockedAt:-.2,reactionMs:10,timingErrorMs:null,decisions:[],keeperBeforeContact:true};
  const records=[kick,{...kick,success:true,outcome:'saved' as const,keeperBeforeContact:false,keeperCommitAt:.01}];
  useGame.getState().set({lang:'en',screen:'stats',settings:{...DEFAULTS,difficulty:'amateur'},records});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try {
    act(()=>root.render(<Ctl.Provider value={ctl}><Stats/></Ctl.Provider>));
    expect(host.querySelector('.keeper-read-form')).toBeNull();
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
    const report=host.querySelector('.keeper-read-form')!;
    expect(report).not.toBeNull();
    expect(report.querySelector('[data-read-rate]')?.textContent).toBe('50%');
    expect(report.querySelector('[data-read-count="correct"]')?.textContent).toContain('1/2');
    expect(report.querySelector('[data-read-count="late"]')?.textContent).toContain('1/2');
    expect(report.querySelector('button[aria-pressed=true]')?.textContent).toBe('Pro');
    act(()=>report.querySelector<HTMLButtonElement>('.read-form-drill')!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({human:'keeper',view:'keeper',readDrill:true,difficulty:'pro',scale:.75,marks:'shooter'}));
    const rival=startPractice.mock.calls[0]![0].shooter;
    expect(membersOf(squad)).not.toContain(rival);
    expect(cpuPool('taker','pro',squad)).toContain(rival);
    expect(useGame.getState().records).toEqual(records);
    expect(useGame.getState().settings.practice).toEqual(DEFAULTS.practice);
  } finally {act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
