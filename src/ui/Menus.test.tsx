// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Title } from './Menus';

describe('home screen while the network is slow', () => {
  let root: Root, host: HTMLDivElement;
  const startDaily = vi.fn(), startMatch = vi.fn(), startTutorial = vi.fn(), play = vi.fn(), connect = vi.fn();
  const ctl = { startDaily, startMatch, startTutorial, play, club: { connect } } as unknown as GameController;
  const button = () => host.querySelector<HTMLButtonElement>('nav > .big, .stage > .big')!;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.clearAllMocks();
    useGame.getState().set({ screen:'title', lang:'ja', settings:{...DEFAULTS,tutorialDone:true}, duel:null });
    useClub.getState().set({net:'connecting',profile:NEWCOMER,news:null});
    host=document.createElement('div'); document.body.append(host); root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Title /></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
  it('offers a local CPU match immediately while connecting, without sending a ranked request',()=>{
    expect(button().disabled).toBe(false);
    expect(button().textContent).toContain('CPUと対戦');
    act(()=>button().click());
    expect(startMatch).toHaveBeenCalledWith({mode:'shootout',difficulty:'amateur',opponent:null});
    expect(play).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });
  it('offers the same safe local match before the first connection attempt',()=>{
    act(()=>useClub.getState().set({net:'idle'}));
    expect(button().textContent).toContain('CPUと対戦'); expect(button().disabled).toBe(false);
    act(()=>button().click()); expect(startMatch).toHaveBeenCalledTimes(1); expect(play).not.toHaveBeenCalled();
  });
  it('keeps the tutorial as the first visit action',()=>{
    act(()=>useGame.getState().set({settings:{...DEFAULTS,tutorialDone:false}}));
    act(()=>button().click()); expect(startTutorial).toHaveBeenCalledWith('first');expect(startMatch).not.toHaveBeenCalled();
  });
  it('offers the daily challenge after the first tutorial, even while connecting',()=>{
    const daily=host.querySelector<HTMLButtonElement>('.daily-home')!;
    expect(daily.disabled).toBe(false);act(()=>daily.click());
    expect(startDaily).toHaveBeenCalledTimes(1);expect(play).not.toHaveBeenCalled();
    act(()=>useGame.getState().set({settings:{...DEFAULTS,tutorialDone:false}}));
    expect(host.querySelector('.daily-home')).toBeNull();
  });
  it('returns to ranked play once connected, without automatically starting a local match',()=>{
    act(()=>useClub.getState().set({net:'online',profile:{...NEWCOMER,coins:600}}));
    expect(button().disabled).toBe(false); expect(button().textContent).not.toContain('CPUと対戦');
    expect(startMatch).not.toHaveBeenCalled(); expect(play).not.toHaveBeenCalled();
    act(()=>button().click());expect(play).toHaveBeenCalledWith(0);
  });
  it('labels the connecting CPU action in English too',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    expect(button().textContent).toContain('Play the CPU');expect(host.querySelector('.me')?.textContent).toContain('Connecting');
  });
});
