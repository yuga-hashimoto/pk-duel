// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { GraphicsChoice } from './Graphics';

let root: Root, host: HTMLDivElement;
const restart = vi.fn(async()=>false);
const ctl = { view: {tier:'medium',requestedTier:'medium',hdrAvailable:true}, qualityAtBoot:'auto', saveSettings: (p: object)=>useGame.getState().set({settings:{...useGame.getState().settings,...p}}), restartWithQuality:restart } as unknown as GameController;
const pick = (text:string) => act(()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===text)!.click());

describe('graphics settings',()=>{
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();
    Object.assign(ctl.view,{tier:'medium',requestedTier:'medium',hdrAvailable:true});
    Object.defineProperty(ctl,'gameplayPerformance',{value:null,configurable:true});
    useGame.getState().set({settings:{...DEFAULTS},persistent:true,lang:'ja'});
    host=document.createElement('div');root=createRoot(host);document.body.append(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><GraphicsChoice/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
  it('shows real quality even in auto mode and asks before restarting',()=>{
    expect(host.textContent).toContain('現在の画質: 中');
    expect(host.querySelector('.quality-apply')).toBeNull();
    pick('低');expect(restart).not.toHaveBeenCalled();
    expect(host.textContent).toContain('再起動後に反映');
    expect(host.querySelector('.quality-apply')).not.toBeNull();
    pick('自動');expect(host.querySelector('.quality-apply')).toBeNull();
  });
  it('explains hardware fallback without rewriting a saved preference or attributing ordinary low graphics to incompatibility',()=>{
    Object.assign(ctl.view,{tier:'low',requestedTier:'high',hdrAvailable:false});
    act(()=>root.render(<Ctl.Provider value={ctl}><GraphicsChoice/></Ctl.Provider>));
    expect(host.querySelector('.quality-fallback')?.textContent).toContain('HDR');
    expect(host.querySelector('.quality-fallback')?.textContent).toContain('低画質');
    expect(useGame.getState().settings.quality).toBe('auto');
    expect(restart).not.toHaveBeenCalled();
    pick('中');
    expect(host.querySelector('.quality-fallback')).not.toBeNull();
    expect(host.querySelector('.quality-apply')).not.toBeNull();
    Object.assign(ctl.view,{tier:'low',requestedTier:'low',hdrAvailable:false});
    act(()=>root.render(<Ctl.Provider value={ctl}><GraphicsChoice/></Ctl.Provider>));
    expect(host.querySelector('.quality-fallback')).toBeNull();
  });
  it('blocks explicit restart in a memory-only session',()=>{
    act(()=>useGame.getState().set({persistent:false}));
    pick('低');
    expect(host.querySelector<HTMLButtonElement>('.quality-apply')!.disabled).toBe(true);
    expect(host.textContent).toContain('終了すると失われる場合があります');
    expect(restart).not.toHaveBeenCalled();
  });
  it('reports a blocked restart without claiming the setting was applied',async()=>{
    pick('低');
    await act(async()=>host.querySelector<HTMLButtonElement>('.quality-apply')!.click());
    expect(restart).toHaveBeenCalledOnce();
    expect(host.textContent).toContain('現在の画質: 中');
    expect(host.querySelector('[role=alert]')?.textContent).toContain('再起動できませんでした');
  });
  it('shows measured live frame cadence only when the controller has a sufficient sample',()=>{
    expect(host.querySelector('.quality-measurement')).toBeNull();
    Object.defineProperty(ctl,'gameplayPerformance',{value:{fps:47.6,p95Ms:37.25,samples:120},configurable:true});
    act(()=>root.render(<Ctl.Provider value={ctl}><GraphicsChoice/></Ctl.Provider>));
    expect(host.querySelector('.quality-measurement')?.textContent).toContain('48 FPS');
    expect(host.querySelector('.quality-measurement')?.textContent).toContain('37.3ms');
  });

  it('suggests the measured slower tier without automatically restarting or overriding a pending choice',()=>{
    Object.defineProperty(ctl,'gameplayPerformance',{value:{fps:36,p95Ms:40,samples:180},configurable:true});
    act(()=>root.render(<Ctl.Provider value={ctl}><GraphicsChoice/></Ctl.Provider>));
    const suggestion=host.querySelector<HTMLButtonElement>('.quality-suggestion');
    expect(suggestion).not.toBeNull();
    expect(useGame.getState().settings.quality).toBe('auto');
    act(()=>suggestion!.click());
    expect(useGame.getState().settings.quality).toBe('low');
    expect(restart).not.toHaveBeenCalled();
    expect(host.querySelector('.quality-suggestion')).toBeNull();
    expect(host.querySelector('.quality-apply')).not.toBeNull();
  });

});
