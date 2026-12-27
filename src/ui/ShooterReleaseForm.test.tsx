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

it('shows timing decisions separately from goal outcomes and opens a matching shooter drill',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const squad=STARTERS;useClub.getState().set({profile:NEWCOMER});
  const startPractice=vi.fn(),ctl={startPractice} as unknown as GameController;
  const kick:KickRecord={at:0,mode:'shooter',role:'shooter',difficulty:'legend',opponentId:'brandt',success:false,outcome:'saved',target:{x:2,y:1},crossing:{x:2,y:1},speed:20,keeperTarget:{x:2,y:1},keeperCommitAt:-.1,shooterLockedAt:-.1,reactionMs:10,timingErrorMs:0,decisions:[],releaseGrade:'within'};
  const records:KickRecord[]=[kick,{...kick,releaseGrade:'early',outcome:'goal',success:true},{...kick,releaseGrade:'late',outcome:'goal',success:true},{...kick,releaseGrade:'none',outcome:'miss',timingErrorMs:null}];
  useGame.getState().set({lang:'en',screen:'stats',settings:{...DEFAULTS,difficulty:'amateur'},records});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={ctl}><Stats/></Ctl.Provider>));
    const report=host.querySelector('.shooter-release-form')!;
    expect(report).not.toBeNull();
    expect(report.querySelector('[data-release-rate]')?.textContent).toBe('25%');
    expect(report.querySelector('[data-release-count="late"] dd')?.textContent).toBe('1/4');
    expect(report.querySelector('[data-release-count="late"] small')?.textContent).toBe('Goals 1/1');
    expect(report.querySelector('[data-release-count="within"] small')?.textContent).toBe('Goals 0/1');
    expect(report.querySelector('button[aria-pressed=true]')?.textContent).toBe('Legend');
    act(()=>report.querySelector<HTMLButtonElement>('.release-form-drill')!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({human:'shooter',view:'shooter',difficulty:'legend',scale:.75,marks:'keeper',choose:true,releaseDrill:true}));
    const rival=startPractice.mock.calls[0]![0].keeper;
    expect(membersOf(squad)).not.toContain(rival);
    expect(cpuPool('keeper','legend',squad)).toContain(rival);
    expect(useGame.getState().records).toEqual(records);
    expect(useGame.getState().settings.practice).toEqual(DEFAULTS.practice);
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
    expect(host.querySelector('.shooter-release-form')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
