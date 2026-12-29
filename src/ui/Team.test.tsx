// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { cardOf, figuresOf, strengthOf, squadStrength, STARTERS, TAKERS, type Squad } from '../core/cards';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Team } from './Team';
import {cardText,translate} from '../i18n';
import {formKey,kickKey} from './Kicks';

describe('lineup comparison before confirming a card replacement', () => {
  let host: HTMLDivElement, root: Root;
  const squad = vi.fn(async (s: Squad) => { useClub.getState().set({ profile: { ...useClub.getState().profile, squad: s } }); });
  const startCardTrial=vi.fn();
  const ctl = { showcase: vi.fn(),startCardTrial, club: { squad } } as unknown as GameController;
  const click = (el: Element) => act(() => (el as HTMLElement).click());
  const pickSlot = (i: number) => click(host.querySelectorAll('.squad button')[i]!);
  const pickCard = (id: string) => {
    const find=()=>host.querySelector(`.album button:has(img[src*="/${id}.webp"])`);
    while(!find()&&host.querySelector('.album-more'))click(host.querySelector('.album-more')!);
    click(find()!);
  };
  const confirm = () => click([...host.querySelectorAll('.detail button')].find((b) => b.textContent?.includes('チームに入れる'))!);
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.clearAllMocks();
    useGame.getState().set({ screen: 'team', lang: 'ja', settings: DEFAULTS,teamReturn:null });
    useClub.getState().set({ net: 'offline', profile: { ...NEWCOMER, owned: { ...NEWCOMER.owned, aoi: 3, silva: 2 }, squad: STARTERS } });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    act(() => root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  it('distinguishes max-level owned cards and updates an open detail immediately',()=>{
    const setLevel=(level:number)=>act(()=>useClub.getState().set({profile:{...useClub.getState().profile,owned:{...useClub.getState().profile.owned,astra:level}}}));
    setLevel(9);
    const face=()=>host.querySelector('.album article:has(img[src*="/astra.webp"])');
    expect(face()?.querySelector('.max-badge')).toBeNull();
    setLevel(10);
    expect(face()?.querySelector('.max-badge')?.textContent).toBe('MAX');
    setLevel(9);pickCard('astra');
    expect(host.querySelector('.detail.max-level')).toBeNull();
    expect(ctl.showcase).toHaveBeenLastCalledWith('astra',false);
    setLevel(10);
    expect(host.querySelector('.detail.max-level .max-badge')?.textContent).toBe('MAX');
    expect(ctl.showcase).toHaveBeenLastCalledWith('astra',true);
    click(host.querySelector('.detail .back')!);
    pickCard('nyberg');
    expect(host.querySelector('.detail.max-level')).toBeNull();
    expect(ctl.showcase).toHaveBeenLastCalledWith('nyberg',false);
  });
  it('shows the acquired player name, signature and actual form in the album without revealing locked players',()=>{
    const before=useClub.getState().profile;
    act(()=>useClub.getState().set({profile:{...before,owned:{...before.owned,sofia_vale:10,mina_kisaragi:1}}}));
    const button=(id:string)=>host.querySelector<HTMLButtonElement>(`.album button:has(img[src*="/${id}.webp"])`)!;
    const check=(id:string,lang:'ja'|'en')=>{
      const c=cardOf(id)!;if(c.kind!=='taker')throw Error('Expected taker');
      const b=button(id);
      expect(b.querySelector('.album-player-name')?.textContent).toBe(cardText(lang,c.profile,'name'));
      expect(b.querySelector('.album-signature')?.textContent).toContain(translate(lang,kickKey(c.signature)));
      expect(b.querySelector('.album-form')?.textContent).toBe(translate(lang,formKey(c.profile.form)));
      expect(b.getAttribute('aria-label')).toContain(cardText(lang,c.profile,'name'));
      expect(b.getAttribute('aria-label')).toContain(translate(lang,formKey(c.profile.form)));
    };
    check('sofia_vale','ja');check('mina_kisaragi','ja');
    expect(button('sofia_vale').getAttribute('aria-label')).toContain('MAX');
    expect(button('sofia_vale').querySelector('.max-badge')).not.toBeNull();
    const locked=[...host.querySelectorAll<HTMLButtonElement>('.album button:has(.card.dark)')];expect(locked.length).toBeGreaterThan(0);
    for(const b of locked){expect(b.querySelector('.album-caption')).toBeNull();expect(b.getAttribute('aria-label')).toBe(translate('ja','unknown'));}
    act(()=>useGame.getState().set({lang:'en'}));check('sofia_vale','en');check('mina_kisaragi','en');
    click(host.querySelectorAll('.tabs button')[1]!);
    const gk=button('silva');expect(gk.querySelector('.album-player-name')?.textContent).toBe(cardText('en',cardOf('silva')!.profile,'name'));
    expect(gk.querySelector('.album-signature, .album-form')).toBeNull();
    expect(squad).not.toHaveBeenCalled();expect(startCardTrial).not.toHaveBeenCalled();
  });
  it('offers card image sharing only for owned cards',()=>{
    pickCard('aoi');
    expect(host.querySelector('.card-share-button')).not.toBeNull();
    click(host.querySelector('.detail .back')!);
    pickCard('nyberg');
    expect(host.querySelector('.card-share-button')).toBeNull();
  });
  it('offers a stronger owned lineup as an explicit preview, never by browsing or canceling',()=>{
    const p=useClub.getState().profile;
    act(()=>useClub.getState().set({profile:{...p,owned:{...p.owned,sofia_vale:10,silva:10}}}));
    const button=()=>host.querySelector('.squad-suggest-toggle')!;
    expect(button()).not.toBeNull();expect(squad).not.toHaveBeenCalled();
    click(button());expect(host.querySelector('.squad-suggest-plan')).not.toBeNull();
    expect(host.querySelector('.squad-suggest-plan')?.textContent).toContain(cardOf('sofia_vale')!.profile.name.ja);
    expect(squad).not.toHaveBeenCalled();
    click(button());expect(host.querySelector('.squad-suggest-plan')).toBeNull();
    expect(squad).not.toHaveBeenCalled();
    click(button());click(host.querySelector('.squad-suggest-apply')!);
    expect(squad).toHaveBeenCalledTimes(1);
    const result=squad.mock.lastCall![0];
    expect(result.takers.includes('sofia_vale')).toBe(true);expect(result.keeper).toBe('silva');
    expect(host.querySelector('.squad-suggest-toggle')).toBeNull();
  });
  it('invalidates a displayed suggestion when the account or proposed levels change',()=>{
    const p=useClub.getState().profile;
    act(()=>useClub.getState().set({profile:{...p,owned:{...p.owned,sofia_vale:10,silva:10}}}));
    click(host.querySelector('.squad-suggest-toggle')!);
    expect(host.querySelector('.squad-suggest-apply')).not.toBeNull();
    act(()=>{const q=useClub.getState().profile;useClub.getState().set({profile:{...q,id:'another-account'}});});
    expect(host.querySelector('.squad-suggest-apply')).toBeNull();
    click(host.querySelector('.squad-suggest-toggle')!);
    act(()=>{const q=useClub.getState().profile;useClub.getState().set({profile:{...q,owned:{...q.owned,sofia_vale:9}}});});
    expect(host.querySelector('.squad-suggest-apply')).toBeNull();expect(squad).not.toHaveBeenCalled();
  });
  it('previews current and candidate card strengths/figures, and commits the selected slot only on confirmation', () => {
    pickSlot(1); pickCard('aoi');
    expect(squad).not.toHaveBeenCalled();
    const from = cardOf(STARTERS.takers[0]!)!, to = cardOf('aoi')!;
    expect(host.querySelector('.lineup-compare')?.textContent).toContain(`${strengthOf(from, 1)} → ${strengthOf(to, 3)}`);
    const expected = figuresOf(to, 3).map((v, i) => v - figuresOf(from, 1)[i]!);
    expect([...host.querySelectorAll('.figure-delta')].map((e) => Number(e.textContent))).toEqual(expected);
    confirm();
    expect(squad).toHaveBeenCalledWith({ ...STARTERS, takers: ['aoi', ...STARTERS.takers.slice(1)] });
  });
  it('previews the implicit weakest slot before adding a taker from the album', () => {
    pickCard('aoi');
    const {owned,squad:before}=useClub.getState().profile;
    const at=before.takers.reduce((best,id,i)=>strengthOf(cardOf(id)!,owned[id]??1)<strengthOf(cardOf(before.takers[best]!)!,owned[before.takers[best]!]??1)?i:best,0);
    const after={...before,takers:before.takers.map((id,i)=>i===at?'aoi':id)};
    const preview=host.querySelector('.lineup-compare');
    expect(preview?.textContent).toContain('#'+(at+1));
    expect(preview?.querySelector('.lineup-team-strength')?.textContent).toContain(`${squadStrength(before,owned)} → ${squadStrength(after,owned)}`);
    expect(squad).not.toHaveBeenCalled();
    confirm();
    expect(squad).toHaveBeenCalledWith(after);
  });
  it('previews the existing keeper when adding a keeper without selecting a slot',()=>{
    const tabs=[...host.querySelectorAll('.tabs button')];
    click(tabs[1]!);
    pickCard('silva');
    expect(host.querySelector('.lineup-compare')?.textContent).toContain('GK');
    expect(squad).not.toHaveBeenCalled();
    confirm();
    expect(squad).toHaveBeenCalledWith({...STARTERS,keeper:'silva'});
  });
  it('allows swapping two selected starters rather than replacing the weakest', () => {
    pickSlot(1); pickCard(STARTERS.takers[1]!);
    const strength=squadStrength(STARTERS,useClub.getState().profile.owned);
    expect(host.querySelector('.lineup-team-strength')?.textContent).toContain(`${strength} → ${strength}`);
    expect(squad).not.toHaveBeenCalled();
    confirm();
    expect(squad).toHaveBeenCalledWith({ ...STARTERS, takers: [STARTERS.takers[1], STARTERS.takers[0], ...STARTERS.takers.slice(2)] });
  });
  it('does not allow an unowned card or the same player to replace a selected slot', () => {
    pickSlot(1); pickCard('nyberg');
    expect(host.querySelector('.lineup-compare')).toBeNull();
    expect([...host.querySelectorAll('.detail button')].some(b => b.textContent?.includes('チームに入れる'))).toBe(false);
    click(host.querySelector('.detail .back')!);
    pickCard(STARTERS.takers[0]!);
    expect(host.querySelector('.lineup-compare')).toBeNull();
    expect([...host.querySelectorAll('.detail button')].some(b => b.textContent?.includes('チームに入れる'))).toBe(false);
    expect(squad).not.toHaveBeenCalled();
  });
  it('can back out without changing the squad, and compare another card in the same slot', () => {
    pickSlot(0); pickCard('silva');
    click(host.querySelector('.detail .back')!);
    expect(squad).not.toHaveBeenCalled();
    expect(host.querySelector('.squad button[aria-pressed=true] small')?.textContent).toBe('GK');
    pickCard('silva'); confirm();
    expect(squad).toHaveBeenCalledWith({ ...STARTERS, keeper: 'silva' });
  });
  it('tests a newly acquired player without replacing a starter or spending anything',()=>{
    pickCard('aoi');click(host.querySelector('.card-trial')!);
    expect(startCardTrial).toHaveBeenCalledWith('aoi',undefined,undefined,expect.objectContaining({limit:36}));expect(squad).not.toHaveBeenCalled();
    click(host.querySelector('.detail .back')!);pickCard('nyberg');
    const preview=host.querySelector('.card-trial')!;
    expect(preview.textContent).toContain('Lv.1');
    expect(preview.textContent).toContain('まだ獲得していません');
    click(preview);
    expect(startCardTrial).toHaveBeenCalledWith('nyberg',undefined,undefined,expect.objectContaining({limit:72}));
    expect(squad).not.toHaveBeenCalled();
  });
  it('offers a separate MAX preview only for an owned card below MAX, without an upgrade or squad change',()=>{
    pickSlot(2);pickCard('aoi');
    const max=()=>host.querySelector<HTMLButtonElement>('.card-trial-max');
    expect(max()?.textContent).toContain('MAX');
    click(max()!);
    expect(startCardTrial).toHaveBeenCalledExactlyOnceWith('aoi',1,undefined,expect.objectContaining({limit:36}),true);
    expect(squad).not.toHaveBeenCalled();
    const p=useClub.getState().profile;
    act(()=>useClub.getState().set({profile:{...p,owned:{...p.owned,aoi:10}}}));
    expect(max()).toBeNull();expect(host.querySelector('.card-trial')).not.toBeNull();
    click(host.querySelector('.detail .back')!);pickCard('nyberg');expect(max()).toBeNull();
  });
  it('passes only the explicitly selected compatible position when launching a trial',()=>{
    pickSlot(2);pickCard('aoi');click(host.querySelector('.card-trial')!);
    expect(startCardTrial).toHaveBeenCalledExactlyOnceWith('aoi',1,undefined,expect.objectContaining({limit:36}));
    expect(squad).not.toHaveBeenCalled();
  });
  it('restores the exact album filters and expanded state through card detail and trial return',()=>{
    const filter=(name:string)=>[...host.querySelectorAll<HTMLButtonElement>('.album-filters button')].find(b=>b.textContent===name)!;
    click(filter(translate('ja','albumOwned')));
    click(host.querySelector('.album-advanced-toggle')!);
    const rarity=cardOf('aoi')!.rarity;
    click(filter('★'+rarity));
    const ids=()=>[...host.querySelectorAll('.album img')].map(i=>i.getAttribute('src'));
    const before=ids();expect(before.some(id=>id?.includes('/aoi.webp'))).toBe(true);
    pickCard('aoi');click(host.querySelector('.detail .back')!);
    expect(host.querySelector('.album-advanced-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(ids()).toEqual(before);
    pickCard('aoi');click(host.querySelector('.card-trial')!);
    const album=startCardTrial.mock.lastCall?.[3];
    expect(album).toMatchObject({options:{filter:'owned',rarity},expanded:true,limit:36});
    act(()=>root.unmount());root=createRoot(host);
    useGame.getState().set({teamReturn:{id:'aoi',slot:null,album}});
    act(()=>root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
    click(host.querySelector('.detail .back')!);
    expect(host.querySelector('.album-advanced-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(ids()).toEqual(before);
    expect(useGame.getState().teamReturn).toBeNull();
    act(()=>root.unmount());root=createRoot(host);act(()=>root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
    expect(host.querySelector('.album-advanced-toggle')?.getAttribute('aria-expanded')).toBe('false');
    expect(ids().length).toBeGreaterThan(before.length);
  });
  it('reopens the tested card and its slot once, then keeps the matching role tab on back',()=>{
    act(()=>root.unmount());root=createRoot(host);
    useGame.getState().set({teamReturn:{id:'silva',slot:-1}});
    act(()=>root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
    expect(host.querySelector('.detail h2')?.textContent).toContain(cardOf('silva')!.profile.name.ja);
    expect(host.querySelector('.lineup-compare')?.textContent).toContain('GK');
    expect(useGame.getState().teamReturn).toBeNull();
    expect(squad).not.toHaveBeenCalled();
    click(host.querySelector('.detail .back')!);
    expect(host.querySelector('.tabs button[aria-pressed=true]')?.textContent).toBe('キーパー');
    expect(host.querySelector('.squad button[aria-pressed=true] small')?.textContent).toBe('GK');
    act(()=>root.unmount());root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
    expect(host.querySelector('.detail')).toBeNull();
    expect(squad).not.toHaveBeenCalled();
  });
  it('renders a bounded first album page, grows on demand, and searches the full owned catalog',()=>{
    const cards=()=>host.querySelectorAll('.album > button');
    expect(TAKERS.length).toBeGreaterThan(36);expect(cards()).toHaveLength(36);
    click(host.querySelector('.album-more')!);expect(cards()).toHaveLength(72);
    const all=Object.fromEntries(TAKERS.map(c=>[c.id,1]));
    act(()=>useClub.getState().set({profile:{...useClub.getState().profile,owned:{...all,mizuno:1}}}));
    expect(cards()).toHaveLength(36);
    const wanted=TAKERS.at(-1)!,search=host.querySelector<HTMLInputElement>('.album-filters input[type="search"]')!;
    act(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,wanted.profile.name.en);search.dispatchEvent(new Event('input',{bubbles:true}));});
    expect(host.querySelector(`.album button img[src*="/${wanted.id}.webp"]`)).not.toBeNull();
    click(host.querySelector('.album-reset')!);expect(cards()).toHaveLength(36);
    expect(squad).not.toHaveBeenCalled();
  });

});
