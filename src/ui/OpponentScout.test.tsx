// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import type { KickRecord } from '../core/types';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Setup } from './Menus';
import {TAKERS} from '../core/cards';

describe('opponent scouting', () => {
  let root: Root, host: HTMLDivElement;
  const startMatch = vi.fn(),startPractice=vi.fn();
  const ctl = { startMatch,startPractice,saveSettings: vi.fn() } as unknown as GameController;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true); vi.clearAllMocks();
    useGame.getState().set({lang:'en',settings:DEFAULTS,screen:'setup',setupMode:'keeper',opponent:null,records:[]});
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
  it('shows only the selected rival and difficulty’s relevant recorded attempts',()=>{
    const keep=(success:boolean,extra:Partial<KickRecord>={}):KickRecord=>({role:'keeper',mode:'keeper',difficulty:'amateur',opponentId:'vega',success,outcome:success?'saved':'goal',...extra} as KickRecord);
    act(()=>useGame.getState().set({records:[keep(true),keep(false),keep(true,{opponentId:'brandt'}),keep(true,{difficulty:'pro'}),keep(false,{outcome:'post'}),keep(true,{mode:'duel'})]}));
    pick('vega');
    const history=()=>scout()?.querySelector('.rival-history');
    expect(history()?.textContent??'').toContain('1/2');
    expect(history()?.textContent??'').toContain('50%');
    act(()=>useGame.getState().set({settings:{...DEFAULTS,difficulty:'pro'}}));
    expect(history()?.textContent??'').toContain('1/1');
    expect(history()?.textContent??'').toContain('100%');
  });
  it('reveals keeper strategies and removes the card when random is selected',()=>{
    act(()=>useGame.getState().set({setupMode:'shooter',opponent:null}));
    pick('brandt');
    expect(scout()?.textContent).toContain('Dive early85%');
    expect(scout()?.textContent).not.toContain('Kicking foot');
    act(()=>host.querySelector<HTMLButtonElement>('.players button:first-child')!.click());
    expect(scout()).toBeNull();
  });
  it('pages through the expanded roster and retains the chosen rival when a search has no matches',()=>{
    expect(host.querySelectorAll('[data-opponent]')).toHaveLength(24);
    act(()=>host.querySelector<HTMLButtonElement>('.opponent-more')!.click());
    expect(host.querySelectorAll('[data-opponent]')).toHaveLength(48);
    pick('vega');
    const search=host.querySelector<HTMLInputElement>('.opponent-search input')!;
    expect(search).not.toBeNull();
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,'no-player-xyz');
      search.dispatchEvent(new Event('input',{bubbles:true}));
    });
    expect(host.querySelectorAll('[data-opponent]')).toHaveLength(1);
    expect(host.querySelector('[data-opponent="vega"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.opponent-pinned')).not.toBeNull();
    expect(scout()).not.toBeNull();
    act(()=>host.querySelector<HTMLButtonElement>('footer button')!.click());
    expect(startMatch).toHaveBeenCalledWith({mode:'keeper',difficulty:DEFAULTS.difficulty,opponent:'vega'});
    act(()=>useGame.getState().set({setupMode:'shooter'}));
    expect(host.querySelector<HTMLInputElement>('.opponent-search input')?.value).toBe('');
    expect(host.querySelector('[data-opponent="vega"]')).toBeNull();
  });

  it('reselects a recent eligible rival beyond the initial page, showing comparable records without starting a match',()=>{
    const id=TAKERS.at(-1)!.id;
    const keep=(opponentId:string,success:boolean,extra:Partial<KickRecord>={}):KickRecord=>({role:'keeper',mode:'keeper',difficulty:DEFAULTS.difficulty,opponentId,success,outcome:success?'saved':'goal',...extra} as KickRecord);
    act(()=>useGame.getState().set({records:[keep('vega',true),keep(id,true),keep(id,false),keep('vega',true,{mode:'duel'}),keep(NEWCOMER.squad.takers[0]!,true)]}));
    expect(host.querySelector(`[data-opponent="${id}"]`)).toBeNull();
    const recent=host.querySelector<HTMLButtonElement>(`[data-recent-rival="${id}"]`)!;
    expect(recent?.textContent).toContain('1/2');
    expect(host.querySelector(`[data-recent-rival="${NEWCOMER.squad.takers[0]}"]`)).toBeNull();
    act(()=>recent.click());
    expect(useGame.getState().opponent).toBe(id);
    expect(host.querySelector(`[data-opponent="${id}"]`)?.getAttribute('aria-pressed')).toBe('true');
    expect(scout()?.getAttribute('data-opponent-id')).toBe(id);
    expect(startMatch).not.toHaveBeenCalled();
  });

  it('opens a guided drill against the selected rival at the same difficulty without starting or changing a match',()=>{
    const before=useGame.getState().settings;
    pick('vega');
    const button=scout()!.querySelector<HTMLButtonElement>('.scout-practice')!;
    expect(button).not.toBeNull();
    act(()=>button.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({human:'keeper',view:'keeper',shooter:'vega',keeper:NEWCOMER.squad.keeper,difficulty:before.difficulty,scale:.75,marks:'shooter',patch:{},returnToSetup:true}));
    expect(startMatch).not.toHaveBeenCalled();
    expect(useGame.getState().settings).toEqual(before);
    expect(useGame.getState().opponent).toBe('vega');
    act(()=>useGame.getState().set({setupMode:'shooter',opponent:null}));
    pick('brandt');act(()=>scout()!.querySelector<HTMLButtonElement>('.scout-practice')!.click());
    expect(startPractice).toHaveBeenLastCalledWith(expect.objectContaining({human:'shooter',view:'shooter',keeper:'brandt',shooter:NEWCOMER.squad.takers[0],marks:'keeper',returnToSetup:true}));
  });

});
