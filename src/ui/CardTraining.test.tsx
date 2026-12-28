// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {ClubError,NEWCOMER,useClub} from '../app/club';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import type {Profile} from '../core/account';
import {cardOf,figuresOf,MAX_LEVEL,strengthOf} from '../core/cards';
import {trainPrice} from '../core/economy';
import {DEFAULTS} from '../storage/db';
import {Ctl} from './hooks';
import {CardDetail} from './Team';
import {figureKeys} from './Card';
import {translate} from '../i18n';

const card=cardOf('astra')!;
describe('confirmed card training feedback',()=>{
  let host:HTMLDivElement,root:Root;
  const train=vi.fn(),sound=vi.fn(),showcase=vi.fn();
  const ctl={club:{train},sound,showcase} as unknown as GameController;
  const profile=(level:number,id='test-account'):Profile=>({...NEWCOMER,id,coins:100000,owned:{...NEWCOMER.owned,[card.id]:level}});
  const set=(p:Profile)=>useClub.getState().set({profile:p});
  const render=()=>act(()=>root.render(<Ctl.Provider value={ctl}><CardDetail card={card} onClose={()=>{}}/></Ctl.Provider>));
  const upgrade=async()=>act(async()=>host.querySelector<HTMLButtonElement>('.training .big')!.click());
  const gain=()=>host.querySelector('.training-gain');
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.stubGlobal('matchMedia',()=>({matches:false}));
    vi.resetAllMocks();
    useGame.getState().set({lang:'en',settings:DEFAULTS});
    useClub.getState().set({net:'online',profile:profile(8)});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);render();
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
  it('shows the exact remaining coin cost and MAX strength without spending, even offline',()=>{
    const plan=()=>host.querySelector('.training-plan');
    const total=(level:number)=>Array.from({length:10-level},(_,i)=>trainPrice(card,level+i)!).reduce((a,b)=>a+b,0);
    expect(plan()?.textContent).toContain(total(8).toLocaleString());
    expect(plan()?.textContent).toContain(`${strengthOf(card,8)} → ${strengthOf(card,10)}`);
    expect(plan()?.querySelector('button')).toBeNull();
    act(()=>useClub.getState().set({net:'offline'}));
    expect(plan()?.textContent).toContain(total(8).toLocaleString());
    act(()=>set(profile(9)));expect(plan()?.textContent).toContain(total(9).toLocaleString());
    act(()=>set(profile(10)));expect(plan()).toBeNull();
    expect(train).not.toHaveBeenCalled();expect(sound).not.toHaveBeenCalled();
  });
  it('shows an optional exact six-attribute MAX projection, without altering current figures or buying anything',()=>{
    const projection=()=>host.querySelector<HTMLDetailsElement>('.training-projection');
    const assertProjection=(c:typeof card,level:number)=>{
      const rows=[...projection()!.querySelectorAll('li')];
      expect(rows.map(r=>r.querySelector('span')?.textContent)).toEqual(figureKeys(c).map(k=>translate('en',k)));
      expect(rows.map(r=>r.querySelector('strong')?.textContent)).toEqual(figuresOf(c,level).map((v,i)=>`${v} → ${figuresOf(c,MAX_LEVEL)[i]}`));
      expect([...host.querySelectorAll('.figures li strong')].map(r=>Number(r.textContent))).toEqual(figuresOf(c,level));
    };
    expect(projection()?.open).toBe(false);assertProjection(card,8);
    act(()=>{projection()!.open=true;});act(()=>set(profile(9)));
    expect(projection()?.open).toBe(true);assertProjection(card,9);
    act(()=>set(profile(MAX_LEVEL)));expect(projection()).toBeNull();
    const keeper=cardOf('mizuno')!;
    act(()=>useClub.getState().set({net:'offline',profile:{...profile(8),owned:{...profile(8).owned,mizuno:2}}}));
    act(()=>root.render(<Ctl.Provider value={ctl}><CardDetail card={keeper} onClose={()=>{}}/></Ctl.Provider>));
    expect(projection()?.open).toBe(false);assertProjection(keeper,2);
    act(()=>root.render(<Ctl.Provider value={ctl}><CardDetail card={keeper} onClose={()=>{}} offer={{price:10,busy:false,why:null,onBuy:vi.fn()}}/></Ctl.Provider>));
    expect(projection()).toBeNull();
    act(()=>{const p=profile(8);const owned={...p.owned};delete owned.mizuno;set({...p,owned});root.render(<Ctl.Provider value={ctl}><CardDetail card={keeper} onClose={()=>{}}/></Ctl.Provider>);});
    expect(projection()).toBeNull();expect(train).not.toHaveBeenCalled();expect(sound).not.toHaveBeenCalled();
  });
  it('shows real strength changes after a confirmed single upgrade, with a special MAX achievement at ten',async()=>{
    expect(gain()).toBeNull();
    train.mockImplementationOnce(async()=>{const p=profile(9);set(p);return p;});
    await upgrade();
    expect(gain()?.textContent).toContain(`${strengthOf(card,8)} → ${strengthOf(card,9)}`);
    expect(gain()?.getAttribute('data-max')).toBe('false');
    expect(sound).toHaveBeenLastCalledWith('confirm');
    train.mockImplementationOnce(async()=>{const p=profile(10);set(p);return p;});
    await upgrade();
    expect(gain()?.textContent).toContain(`${strengthOf(card,9)} → ${strengthOf(card,10)}`);
    expect(gain()?.getAttribute('data-max')).toBe('true');
    expect(gain()?.textContent).toContain('MAX');
    expect(sound).toHaveBeenLastCalledWith('cheer');
    expect(host.querySelector('.training .big')).toBeNull();
  });
  it('does not celebrate a rejected request or an unchanged response',async()=>{
    train.mockRejectedValueOnce(new ClubError('coins'));await upgrade();
    expect(gain()).toBeNull();expect(sound).not.toHaveBeenCalled();expect(host.querySelector('.training .warn')).not.toBeNull();
    train.mockResolvedValueOnce(profile(8));await upgrade();
    expect(gain()).toBeNull();expect(sound).not.toHaveBeenCalled();
    act(()=>set(profile(10)));
    expect(gain()).toBeNull();expect(host.querySelector('.max-badge')?.textContent).toBe('MAX');
  });
  it('allows only one request while a training response is pending',async()=>{
    let resolve!:(p:Profile)=>void;
    const reply=new Promise<Profile>(r=>{resolve=r;});
    train.mockReturnValueOnce(reply);
    const button=host.querySelector<HTMLButtonElement>('.training .big')!;
    act(()=>{button.click();button.click();});
    expect(train).toHaveBeenCalledTimes(1);expect(button.disabled).toBe(true);expect(gain()).toBeNull();
    await act(async()=>{const p=profile(9);set(p);resolve(p);await reply;});
    expect(gain()).not.toBeNull();expect(sound).toHaveBeenCalledTimes(1);
  });
  it('ignores the previous account response after the visible account changes',async()=>{
    let resolve!:(p:Profile)=>void;
    const reply=new Promise<Profile>(r=>{resolve=r;});
    train.mockReturnValueOnce(reply);
    act(()=>host.querySelector<HTMLButtonElement>('.training .big')!.click());
    act(()=>set(profile(9,'other-account')));
    await act(async()=>{resolve(profile(9));await reply;});
    expect(gain()).toBeNull();expect(sound).not.toHaveBeenCalled();
  });
  it('does not play a late training celebration after the player detail is left',async()=>{
    let resolve!:(p:Profile)=>void;
    const reply=new Promise<Profile>(r=>{resolve=r;});
    train.mockReturnValueOnce(reply);
    act(()=>host.querySelector<HTMLButtonElement>('.training .big')!.click());
    act(()=>root.render(null));
    await act(async()=>{const p=profile(9);set(p);resolve(p);await reply;});
    expect(sound).not.toHaveBeenCalled();expect(gain()).toBeNull();
  });
  it('does not replay an achievement if an unrelated account refreshes or the current level changes',async()=>{
    train.mockImplementationOnce(async()=>{const p=profile(9);set(p);return p;});await upgrade();
    expect(gain()).not.toBeNull();
    act(()=>set(profile(9,'other-account')));expect(gain()).toBeNull();
    act(()=>set(profile(10,'other-account')));expect(gain()).toBeNull();
  });
});
