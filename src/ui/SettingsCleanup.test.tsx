// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import {DEFAULTS} from '../storage/db';
import {Ctl} from './hooks';
import {SettingsScreen} from './Reports';

describe('streamlined settings',()=>{
  let host:HTMLDivElement,root:Root;
  const saveSettings=vi.fn((p:object)=>useGame.getState().set({settings:{...useGame.getState().settings,...p}}));
  const ctl={view:{tier:'medium',requestedTier:'medium',hdrAvailable:true},qualityAtBoot:'auto',gameplayPerformance:null,saveSettings} as unknown as GameController;
  const render=()=>act(()=>root.render(<Ctl.Provider value={ctl}><SettingsScreen/></Ctl.Provider>));
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();
    useGame.getState().set({screen:'settings',lang:'en',persistent:true,settings:{...DEFAULTS,foot:'left'}});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);render();
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
  it('keeps core and accessibility controls exposed without a redundant kicking-foot selector',()=>{
    const details=host.querySelector<HTMLDetailsElement>('.settings-appearance')!;
    expect(details?.open).toBe(false);
    expect(host.textContent).not.toContain('Kicking foot');
    for(const label of ['Language','Master volume','Crowd','Effects','Graphics','Sensitivity','Slow motion before the kick','Replays','Vibration','Camera shake']){
      const control=[...host.querySelectorAll('.choice,.slide')].find(x=>x.querySelector('span')?.textContent===label);
      expect(control,label).toBeDefined();expect(control?.closest('details'),label).toBeNull();
    }
    const profile=[...host.querySelectorAll('button')].find(b=>b.textContent==='Profile');
    expect(profile).toBeDefined();expect(profile?.closest('details')).toBeNull();
    expect(useGame.getState().settings.foot).toBe('left');
  });
  it('leaves optional appearance controls usable and never changes the persisted legacy foot',()=>{
    act(()=>useGame.getState().set({settings:{...useGame.getState().settings,cup:{...DEFAULTS.cup,best:1}}}));
    const details=host.querySelector<HTMLDetailsElement>('.settings-appearance')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toContain('Time and weather');
    expect(details.textContent).toContain('Ball');expect(details.textContent).toContain('Kit');
    act(()=>details.querySelector('summary')!.click());expect(details.open).toBe(true);
    act(()=>[...details.querySelectorAll('button')].find(b=>b.textContent==='Night')!.click());
    expect(saveSettings).toHaveBeenCalledWith({ambience:'night'});
    expect(useGame.getState().settings.foot).toBe('left');
    expect(details.open).toBe(true);
  });
});
