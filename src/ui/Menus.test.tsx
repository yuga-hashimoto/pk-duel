// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { NetGate, Title } from './Menus';
import { ProfileScreen } from './Profile';

describe('home screen while the network is slow', () => {
  let root: Root, host: HTMLDivElement;
  const startDaily = vi.fn(), startMatch = vi.fn(), startTutorial = vi.fn(), play = vi.fn(), connect = vi.fn(), saveSettings = vi.fn(), showcase=vi.fn();
  const ctl = { startDaily, startMatch, startTutorial, play, saveSettings, showcase, club: { connect } } as unknown as GameController;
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
  it('shows venues only after choosing ranked play and confirms before spending or saving',()=>{
    act(()=>useClub.getState().set({net:'online',profile:{...NEWCOMER,coins:600,rookie:0}}));
    expect(host.querySelector('.venues')).toBeNull();
    const before=host.querySelector('nav')?.firstElementChild;
    expect(before?.className).toBe('stage');
    act(()=>button().click());
    const venues=()=>Array.from(host.querySelectorAll<HTMLButtonElement>('.venues button'));
    expect(venues()).toHaveLength(4); expect(venues()[2]?.disabled).toBe(true); expect(venues()[3]?.disabled).toBe(true);
    act(()=>venues()[1]?.click()); expect(venues()[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(play).not.toHaveBeenCalled(); expect(saveSettings).not.toHaveBeenCalled();
    act(()=>host.querySelector<HTMLButtonElement>('.venue-picker .back')?.click());
    expect(host.querySelector('.venues')).toBeNull(); expect(play).not.toHaveBeenCalled();
    act(()=>button().click()); expect(venues()[0]?.getAttribute('aria-pressed')).toBe('true');
    act(()=>venues()[1]?.click());
    act(()=>host.querySelector<HTMLButtonElement>('.venue-picker [data-primary]')?.click());
    expect(saveSettings).toHaveBeenCalledWith({venue:'arena'}); expect(play).toHaveBeenCalledWith(200);
  });
  it('prevents confirming an unaffordable selection when the balance drops',()=>{
    act(()=>useClub.getState().set({net:'online',profile:{...NEWCOMER,coins:200,rookie:0}}));
    act(()=>button().click());
    act(()=>host.querySelectorAll<HTMLButtonElement>('.venues button')[1]?.click());
    act(()=>useClub.getState().set({profile:{...NEWCOMER,coins:50,rookie:0}}));
    expect(host.querySelector<HTMLButtonElement>('.venue-picker [data-primary]')?.disabled).toBe(true);
    expect(play).not.toHaveBeenCalled(); expect(saveSettings).not.toHaveBeenCalled();
  });
  it('clears a pending venue when the network is lost, retaining immediate local play',()=>{
    act(()=>useClub.getState().set({net:'online',profile:{...NEWCOMER,coins:600,rookie:0}}));
    act(()=>button().click());
    act(()=>host.querySelectorAll<HTMLButtonElement>('.venues button')[1]?.click());
    act(()=>useClub.getState().set({net:'offline'}));
    expect(host.querySelector('.venue-picker')).toBeNull(); expect(button().textContent).toContain('CPUと対戦');
    act(()=>button().click()); expect(startMatch).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled(); expect(saveSettings).not.toHaveBeenCalled();
    act(()=>useClub.getState().set({net:'online'})); expect(host.querySelector('.venues')).toBeNull();
    act(()=>button().click()); expect(host.querySelector('.venues button')?.getAttribute('aria-pressed')).toBe('true');
  });
  it('shows an update message, keeps local CPU and retry available, and hides ranked rewards',()=>{
    act(()=>useClub.getState().set({net:'old',profile:{...NEWCOMER,coins:600,rookie:0}}));
    expect(host.querySelector('.me')?.textContent).toContain('アプリを新しくしてください');
    expect(host.querySelector('.home-rewards')).toBeNull();
    expect(button().textContent).toContain('CPUと対戦');
    act(()=>button().click());expect(startMatch).toHaveBeenCalledTimes(1);expect(play).not.toHaveBeenCalled();
    act(()=>host.querySelector<HTMLButtonElement>('nav > .more')?.click());expect(connect).toHaveBeenCalledTimes(1);
    act(()=>root.render(<Ctl.Provider value={ctl}><NetGate><p>SECRET ONLINE CONTENT</p></NetGate></Ctl.Provider>));
    expect(host.textContent).toContain('アプリを新しくしてください');
    expect(host.textContent).not.toContain('SECRET ONLINE CONTENT');
    act(()=>host.querySelector<HTMLButtonElement>('.gate button')?.click());expect(connect).toHaveBeenCalledTimes(2);
  });
  it('keeps the cached account controls available while catalog data is unavailable',async()=>{
    const deleteAccount=vi.fn(async()=>{}),signOut=vi.fn(async()=>{});
    const oldCtl={...ctl,club:{...ctl.club,token:'cached-auth',deleteAccount,signOut}} as unknown as GameController;
    act(()=>useClub.getState().set({net:'old',profile:{...NEWCOMER,id:'cached',linked:['google']}}));
    act(()=>root.render(<Ctl.Provider value={oldCtl}><Title/></Ctl.Provider>));
    act(()=>host.querySelector<HTMLButtonElement>('button.me')?.click());
    expect(useGame.getState().screen).toBe('profile');
    act(()=>root.render(<Ctl.Provider value={oldCtl}><ProfileScreen/></Ctl.Provider>));
    expect(host.textContent).toContain('アプリを新しくしてください');
    expect(host.querySelector('input')).toBeNull();
    const byText=(s:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===s)!;
    await act(async()=>byText('ログアウト').click());expect(signOut).toHaveBeenCalledTimes(1);
    act(()=>byText('アカウントを削除').click());expect(deleteAccount).not.toHaveBeenCalled();
    await act(async()=>byText('削除する').click());expect(deleteAccount).toHaveBeenCalledTimes(1);
  });
  it('updates the home ace while rotating and removes the media listener when leaving home',()=>{
    act(()=>useGame.getState().set({settings:{...DEFAULTS,tutorialDone:false}}));
    const media=Object.assign(new EventTarget(),{matches:false});
    vi.stubGlobal('matchMedia',()=>media);
    const rotate=(portrait:boolean)=>act(()=>{media.matches=portrait;media.dispatchEvent(new Event('change'));});
    act(()=>useGame.getState().set({settings:{...DEFAULTS,tutorialDone:true}}));
    expect(showcase).not.toHaveBeenCalled();
    rotate(true);expect(showcase).toHaveBeenLastCalledWith(NEWCOMER.squad.takers[0]);
    rotate(false);expect(showcase).toHaveBeenLastCalledWith(null);
    rotate(true);expect(showcase).toHaveBeenLastCalledWith(NEWCOMER.squad.takers[0]);
    act(()=>root.render(<Ctl.Provider value={ctl}><div>Settings</div></Ctl.Provider>));
    expect(showcase).toHaveBeenLastCalledWith(null);
    const count=showcase.mock.calls.length;
    rotate(false);rotate(true);expect(showcase).toHaveBeenCalledTimes(count);
  });
  it('does not restore the home character during venue selection when rotating',()=>{
    act(()=>useGame.getState().set({settings:{...DEFAULTS,tutorialDone:false}}));
    const media=Object.assign(new EventTarget(),{matches:true});
    vi.stubGlobal('matchMedia',()=>media);
    act(()=>{useGame.getState().set({settings:{...DEFAULTS,tutorialDone:true}});useClub.getState().set({net:'online',profile:{...NEWCOMER,coins:600,rookie:0}});});
    expect(showcase).toHaveBeenLastCalledWith(NEWCOMER.squad.takers[0]);
    act(()=>button().click());expect(showcase).toHaveBeenLastCalledWith(null);
    const count=showcase.mock.calls.length;
    act(()=>{media.matches=false;media.dispatchEvent(new Event('change'));media.matches=true;media.dispatchEvent(new Event('change'));});
    expect(showcase).toHaveBeenCalledTimes(count);
    act(()=>host.querySelector<HTMLButtonElement>('.venue-picker .back')?.click());
    expect(showcase).toHaveBeenLastCalledWith(NEWCOMER.squad.takers[0]);
  });
  it('labels the connecting CPU action in English too',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    expect(button().textContent).toContain('Play the CPU');expect(host.querySelector('.me')?.textContent).toContain('Connecting');
  });
});
