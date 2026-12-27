// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEWCOMER, useClub } from '../app/club';
import type { GameController } from '../app/controller';
import { useGame } from '../app/store';
import { cardOf, figuresOf, strengthOf, STARTERS, type Squad } from '../core/cards';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Team } from './Team';

describe('lineup comparison before confirming a card replacement', () => {
  let host: HTMLDivElement, root: Root;
  const squad = vi.fn(async (s: Squad) => { useClub.getState().set({ profile: { ...useClub.getState().profile, squad: s } }); });
  const ctl = { showcase: vi.fn(), club: { squad } } as unknown as GameController;
  const click = (el: Element) => act(() => (el as HTMLElement).click());
  const pickSlot = (i: number) => click(host.querySelectorAll('.squad button')[i]!);
  const pickCard = (id: string) => click(host.querySelector(`.album button:has(img[src*="/${id}.webp"])`)!);
  const confirm = () => click([...host.querySelectorAll('.detail button')].find((b) => b.textContent?.includes('チームに入れる'))!);
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.clearAllMocks();
    useGame.getState().set({ screen: 'team', lang: 'ja', settings: DEFAULTS });
    useClub.getState().set({ net: 'offline', profile: { ...NEWCOMER, owned: { ...NEWCOMER.owned, aoi: 3, silva: 2 }, squad: STARTERS } });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    act(() => root.render(<Ctl.Provider value={ctl}><Team /></Ctl.Provider>));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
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
  it('allows swapping two selected starters rather than replacing the weakest', () => {
    pickSlot(1); pickCard(STARTERS.takers[1]!);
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
});
