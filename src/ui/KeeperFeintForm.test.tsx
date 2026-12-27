// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {NEWCOMER,useClub} from '../app/club';
import {STARTERS,membersOf} from '../core/cards';
import {cpuPool} from '../core/cpu';
import {useGame} from '../app/store';
import type {KickRecord} from '../core/types';
import {DEFAULTS} from '../storage/db';
import {Stats} from './Reports';
import {Ctl} from './hooks';
import type {GameController} from '../app/controller';

it('shows the actual fake-input and CPU-decision rates only on the goalkeeper report and uses its chosen difficulty',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const squad={...STARTERS,takers:['aoi',...STARTERS.takers.slice(1)]};
  useClub.getState().set({profile:{...NEWCOMER,squad,owned:{...NEWCOMER.owned,aoi:1}}});
  const startPractice=vi.fn();
  const base:KickRecord={at:0,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:false,outcome:'goal',target:{x:2,y:1},crossing:null,speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.2,reactionMs:null,timingErrorMs:null,decisions:[{by:'shooter',strategy:'baited',lockedAt:-.2,reactionDelay:.2,newestObservation:-.4,target:{x:2,y:1}}],keeperFeints:{count:1,firstAt:-1}};
  const records=[base,{...base,keeperFeints:{count:0,firstAt:null},outcome:'miss' as const,decisions:[]},{...base,keeperFeints:undefined}];
  useGame.getState().set({screen:'stats',statsRole:'shooter',lang:'en',settings:{...DEFAULTS,difficulty:'pro'},records});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={{startPractice} as unknown as GameController}><Stats/></Ctl.Provider>));
    expect(host.querySelector('.keeper-feint-form')).toBeNull();
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
    const report=host.querySelector('.keeper-feint-form')!;
    expect(report.querySelector('[data-feint-used]')?.textContent).toBe('1/2');
    expect(report.querySelector('[data-feint-strategy="baited"] dd')?.textContent).toBe('1/1');
    expect(report.querySelector('[data-feint-strategy="plan"] dd')?.textContent).toBe('0/1');
    const other=[...report.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='Legend')!;
    act(()=>other.click());expect(report.querySelector('[data-feint-used]')).toBeNull();
    act(()=>report.querySelector<HTMLButtonElement>('.bait-form-drill')!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({human:'keeper',view:'keeper',difficulty:'legend',baitDrill:true,returnToStats:true,patch:{bait:5,punish:0,feintRate:0}}));
    const rival=startPractice.mock.calls[0]![0].shooter;
    expect(membersOf(squad)).not.toContain(rival);
    expect(cpuPool('taker','legend',squad)).toContain(rival);
    expect(useGame.getState().records).toEqual(records);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
