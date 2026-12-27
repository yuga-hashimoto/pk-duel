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

it('starts an explicitly saved drill from Solo, preserving the exact conditions and rejecting a rival now in the squad',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const startPractice=vi.fn(),saveSettings=vi.fn(),ctl={startPractice,saveSettings} as unknown as GameController;
  useClub.getState().set({profile:NEWCOMER,net:'offline'});
  const preset={...DEFAULTS.practice,role:'keeper',difficulty:'pro',speed:.5,length:5,keeperObjective:'bait',opponents:{shooter:'brandt',keeper:'vega'}} as const;
  const incompatible={...preset,opponents:{...preset.opponents,keeper:NEWCOMER.squad.takers[0]!}};
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  useGame.getState().set({lang:'en',settings:{...DEFAULTS,practicePresets:[preset,null,incompatible]},screen:'solo'});
  try{
    act(()=>root.render(<Ctl.Provider value={ctl}><Solo/></Ctl.Provider>));
    expect(host.querySelector('.preset-quick')).not.toBeNull();
    act(()=>host.querySelector<HTMLButtonElement>('.preset-quick-toggle')!.click());
    const starts=host.querySelectorAll<HTMLButtonElement>('.preset-quick-start');
    expect(starts).toHaveLength(2);expect(starts[0]!.disabled).toBe(false);expect(starts[1]!.disabled).toBe(true);
    expect(host.querySelector('.preset-quick')?.textContent).toContain('Bait the shooter');
    expect(startPractice).not.toHaveBeenCalled();expect(saveSettings).not.toHaveBeenCalled();
    act(()=>starts[0]!.click());
    expect(saveSettings).toHaveBeenCalledWith({practice:preset,practiceStarted:true});
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({manualRecord:true,human:'keeper',shooter:'vega',difficulty:'pro',scale:.5,limit:5,baitDrill:true,patch:{bait:5,punish:0,feintRate:0}}));
    act(()=>starts[1]!.click());expect(startPractice).toHaveBeenCalledTimes(1);
    expect(useGame.getState().settings.practicePresets).toEqual([preset,null,incompatible]);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
