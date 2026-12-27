// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Setup } from './Menus';

describe('opponent scouting', () => {
  let root: Root, host: HTMLDivElement;
  const startMatch = vi.fn();
  const ctl = { startMatch, saveSettings: vi.fn() } as unknown as GameController;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true); vi.clearAllMocks();
    useGame.getState().set({lang:'en',settings:DEFAULTS,screen:'setup',setupMode:'keeper',opponent:null});
    useClub.getState().set({profile:NEWCOMER});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Setup /></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
  const pick = (id:string) => act(()=>host.querySelector<HTMLButtonElement>(`[data-opponent="${id}"]`)!.click());
  const scout = () => host.querySelector('.opponent-scout');
  it('reveals the selected taker’s actual kick weights and their own form next to their button',()=>{
    expect(scout()).toBeNull(); pick('vega');
    expect(scout()?.previousElementSibling?.getAttribute('data-opponent')).toBe('vega');
    expect(scout()?.textContent).toContain('Power88%');
    expect(scout()?.textContent).toContain('Form Full Sprint');
    expect(scout()?.textContent).toContain('Run-up Long');
    expect(scout()?.textContent).toContain('Kicking foot');
    act(()=>host.querySelector<HTMLButtonElement>('footer button')!.click());
    expect(startMatch).toHaveBeenCalledWith({mode:'keeper',difficulty:DEFAULTS.difficulty,opponent:'vega'});
  });
  it('reveals keeper strategies and removes the card when random is selected',()=>{
    act(()=>useGame.getState().set({setupMode:'shooter',opponent:null}));
    pick('brandt');
    expect(scout()?.textContent).toContain('Dive early85%');
    expect(scout()?.textContent).not.toContain('Kicking foot');
    act(()=>host.querySelector<HTMLButtonElement>('.players button:first-child')!.click());
    expect(scout()).toBeNull();
  });
});
