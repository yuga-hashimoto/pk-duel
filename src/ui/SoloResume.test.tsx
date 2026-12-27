// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {NEWCOMER,useClub} from '../app/club';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import {DEFAULTS} from '../storage/db';
import {Solo} from './Menus';
import {Ctl} from './hooks';

it('repeats only the explicitly started compatible manual practice, without changing saved settings',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const startPractice=vi.fn(),ctl={startPractice} as unknown as GameController;
  useClub.getState().set({profile:NEWCOMER,net:'offline'});
  const practice={...DEFAULTS.practice,role:'keeper' as const,difficulty:'pro' as const,length:5 as const,keeperObjective:'read' as const,opponents:{shooter:'brandt',keeper:'vega'}};
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  useGame.getState().set({lang:'en',settings:{...DEFAULTS,practice},screen:'solo'});
  try{
    act(()=>root.render(<Ctl.Provider value={ctl}><Solo/></Ctl.Provider>));
    expect(host.querySelector('.last-practice')).toBeNull();
    act(()=>useGame.getState().set({settings:{...DEFAULTS,practice,practiceStarted:true}}));
    const button=host.querySelector<HTMLButtonElement>('.last-practice')!;
    expect(button).not.toBeNull();expect(button.textContent).toContain('Pro');expect(button.textContent).toContain('Read the direction');expect(button.textContent).toContain('Kicks 5');
    expect(host.querySelector('.modes')!.compareDocumentPosition(host.querySelector('.daily-block')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    act(()=>button.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({manualRecord:true,human:'keeper',shooter:'vega',difficulty:'pro',limit:5,readDrill:true}));
    expect(useGame.getState().settings.practice).toEqual(practice);
    act(()=>useGame.getState().set({settings:{...DEFAULTS,practiceStarted:true,practice:{...practice,opponents:{...practice.opponents,keeper:NEWCOMER.squad.takers[0]!}}}}));
    expect(host.querySelector('.last-practice')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
