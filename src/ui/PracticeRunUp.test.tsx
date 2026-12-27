// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { DEFAULTS, type Settings } from '../storage/db';
import { Ctl } from './hooks';
import { Practice } from './Menus';

describe('practice run-up setup', () => {
  let root: Root, host: HTMLDivElement;
  const startPractice = vi.fn();
  const saveSettings = vi.fn((p: Partial<Settings>) => useGame.getState().set({ settings: { ...useGame.getState().settings, ...p } }));
  const ctl = { startPractice, saveSettings } as unknown as GameController;
  const click = (group: string, label: string) => {
    const b = [...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${group}"] button`)].find(b => b.textContent === label);
    expect(b).toBeDefined();
    act(() => b!.click());
  };
  const start = () => act(() => host.querySelector<HTMLButtonElement>('footer button')!.click());
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    useGame.getState().set({ screen: 'practice', lang: 'en', settings: DEFAULTS });
    useClub.getState().set({ profile: NEWCOMER });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    act(() => root.render(<Ctl.Provider value={ctl}><Practice /></Ctl.Provider>));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

  it('passes a chosen CPU run-up and technique into the drill', () => {
    click('Run-up', 'Hop');
    click('Kicks', 'Power');
    start();
    expect(startPractice.mock.calls[0]![0]).toMatchObject({ human: 'keeper', cpuRunUp: 'hop', technique: 'instep' });
    expect(useGame.getState().settings.practice).toMatchObject({ role: 'keeper', runUp: 'hop', technique: 'instep' });
    expect(useGame.getState().settings.practiceStarted).toBe(true);
  });
  it('offers a separate varied approach choice and does not show a fixed personal best',()=>{
    click('Run-up','Vary each kick');
    expect(host.querySelector('.practice-personal-best')).toBeNull();
    start();
    expect(startPractice.mock.calls[0]![0]).toMatchObject({human:'keeper',mixedRunUp:true});
    expect(useGame.getState().settings.practice.runUp).toBe('mixed');
  });
  it('defaults to any run-up and never forces it when playing as the shooter', () => {
    start();
    expect(startPractice.mock.calls[0]![0].cpuRunUp).toBeUndefined();
    click('Run-up', 'Hop');
    click('Role', 'Shooter');
    expect(host.querySelector('[aria-label="Run-up"]')).toBeNull();
    start();
    expect(startPractice.mock.calls[1]![0].cpuRunUp).toBeUndefined();
    expect(useGame.getState().settings.practice).toMatchObject({ role: 'shooter', runUp: 'hop' });
    expect(useGame.getState().settings.difficulty).toBe(DEFAULTS.difficulty);
  });
  it('saves a configured drill without starting it, then restores that exact draft on demand',()=>{
    click('Role','Shooter');click('Speed','50%');click('Target area','Six-zone challenge');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-presets-toggle')!.click());
    const row=()=>host.querySelector('[data-preset="0"]')!;
    act(()=>row().querySelector<HTMLButtonElement>('.preset-save')!.click());
    expect(startPractice).not.toHaveBeenCalled();
    const p=useGame.getState().settings;
    expect(p.practicePresets[0]).toMatchObject({role:'shooter',speed:.5,targetZone:'tour',difficulty:'amateur'});
    expect(p.practice).toEqual(DEFAULTS.practice);
    expect(p.practiceStarted).toBe(false);
    click('Role','Goalkeeper');click('Speed','100%');
    act(()=>row().querySelector<HTMLButtonElement>('.preset-load')!.click());
    expect(startPractice).not.toHaveBeenCalled();
    start();
    expect(startPractice.mock.calls[0]![0]).toMatchObject({human:'shooter',scale:.5,targetTour:true,difficulty:'amateur'});
    expect(useGame.getState().settings.difficulty).toBe(DEFAULTS.difficulty);
  });

  it('explains the real difficulty parameters for the chosen role without changing normal settings',()=>{
    const preview=()=>host.querySelector('.difficulty-preview')!;
    expect(preview()).not.toBeNull();
    expect(preview().querySelector('[data-difficulty-role="keeper"]')?.textContent).toContain('660 ms');
    expect(preview().querySelector('[data-difficulty-role="shooter"]')).toBeNull();
    act(()=>[...host.querySelectorAll<HTMLButtonElement>('.levels button')].find(b=>b.textContent==='Legend')!.click());
    expect(preview().textContent).toContain('470 ms');
    expect(preview().textContent).toContain('79–95 km/h');
    click('Role','Shooter');
    expect(preview().querySelector('[data-difficulty-role="keeper"]')).toBeNull();
    expect(preview().textContent).toContain('31 ms after ideal');
    expect(preview().textContent).toContain('200 ms');
    expect(preview().textContent).not.toContain('±');
    expect(useGame.getState().settings.difficulty).toBe(DEFAULTS.difficulty);
    expect(startPractice).not.toHaveBeenCalled();
  });

  it('lets a shooter choose timing practice separately from goal placement',()=>{
    click('Role','Shooter');click('Drill objective','Release timing');
    expect(host.querySelector('[aria-label="Target area"]')).toBeNull();
    start();
    expect(startPractice.mock.calls[0]![0]).toMatchObject({human:'shooter',releaseDrill:true,manualRecord:true});
    expect(startPractice.mock.calls[0]![0].targetZone).toBeUndefined();
    expect(useGame.getState().settings.practice.targetZone).toBe('timing');
  });

});
