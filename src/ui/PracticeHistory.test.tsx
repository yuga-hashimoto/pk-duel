// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useGame} from '../app/store';
import {NEWCOMER,useClub} from '../app/club';
import {DEFAULTS} from '../storage/db';
import {keyForPractice} from '../app/practiceRecord';
import type {Scenario} from '../app/scenarios';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {PracticeHistory} from './PracticeHistory';

it('filters before pagination, keeps the original best order and retries the exact selected drill',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const scenario:Scenario={manualRecord:true,human:'shooter',view:'shooter',shooter:'draven',keeper:'silva',difficulty:'pro',scale:1,marks:null,gaze:false,patch:{feintRate:0}};
  const records=Array.from({length:6},(_,i)=>{
    const s={...scenario,difficulty:i<4?'amateur' as const:'pro' as const,scale:i===5?.5 as const:1 as const,targetZone:(i%6) as 0|1|2|3|4|5};
    return {key:keyForPractice(s,s.shooter,s.keeper,'right','auto')!,best:i+1};
  });
  useClub.getState().set({profile:NEWCOMER});
  useGame.getState().set({lang:'en',settings:{...DEFAULTS,practiceRecords:records}});
  const startPractice=vi.fn(),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const rows=()=>[...host.querySelectorAll('.practice-history-row')];
  const click=(group:string,label:string)=>act(()=>[...host.querySelectorAll<HTMLButtonElement>(`[data-history-filter="${group}"] button`)].find(b=>b.textContent===label)!.click());
  try{
    act(()=>root.render(<Ctl.Provider value={{startPractice} as unknown as GameController}><PracticeHistory role="shooter"/></Ctl.Provider>));
    expect(rows()).toHaveLength(4);
    act(()=>host.querySelector<HTMLButtonElement>('.practice-history>.more')!.click());expect(rows()).toHaveLength(6);
    click('difficulty','Pro');expect(rows()).toHaveLength(2);expect(rows()[0]!.textContent).toContain('100%');
    click('pace','50%');expect(rows()).toHaveLength(1);expect(rows()[0]!.textContent).toContain('50%');
    act(()=>rows()[0]!.querySelector('button')!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({difficulty:'pro',scale:.5,targetZone:5,returnToStats:true}));
    click('difficulty','Amateur');expect(rows()).toHaveLength(0);
    expect(host.querySelector('.practice-history header b')?.textContent).toBe('0/6');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-history-reset')!.click());expect(rows()).toHaveLength(4);
    expect(useGame.getState().settings.practiceRecords).toEqual(records);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
