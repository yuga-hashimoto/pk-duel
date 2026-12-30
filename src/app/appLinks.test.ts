import { afterEach, describe, expect, it, vi } from 'vitest';
import { INVITE } from '../core/arrival';
import { AppLinks, linkArrival } from './appLinks';
import { useGame } from './store';

const SERVER = 'https://game.example';
const game = () => ({ seek: vi.fn(async () => undefined), startDaily: vi.fn() });
const vault = () => { const m = new Map<string, unknown>(); return { load: async (k: string) => m.get(k), save: async (k: string, v: unknown) => void m.set(k, v) }; };
const set = useGame.getState().set, settle = () => new Promise((r) => setTimeout(r));
const invite = (code: string) => `${SERVER}/?via=invite&friend=${code}`;
const start = async (store = vault(), launch: string | null = null) => {
  const club = { via: null as string | null }, links = new AppLinks(SERVER, store, club as never, 'android'), c = game();
  await links.ready(c, launch); return { links, c, club };
};
afterEach(() => { vi.useRealTimers(); set({ screen: 'boot', dare: null, settings: { ...useGame.getState().settings, tutorialDone: false } }); });

describe('links opened in the app', () => {
  it('takes only our own start page with a reason to come', () => {
    expect(linkArrival(invite('1234'), SERVER)?.code).toBe('1234');
    for (const link of ['https://evil.example/?via=invite&friend=1234', 'http://game.example/?via=share', `${SERVER}/about?via=share`, `${SERVER}/?friend=1234`, 'nonsense']) expect(linkArrival(link, SERVER), link).toBeNull();
    expect(linkArrival(invite('1234'), '')).toBeNull();
  });
  it('acts at home at once: an invitation, a challenge card, the daily five', async () => {
    set({ screen: 'title' });
    const { links, c, club } = await start();
    links.opened(invite('1234')); await settle(); expect(c.seek).toHaveBeenCalledWith({ mode: 'friend', code: '1234' }); expect(club.via).toBe('invite');
    links.opened(`${SERVER}/?via=dare&daily=20000-3`); await settle(); expect(useGame.getState().dare).toEqual({ day: 20000, score: 3 });
    links.opened(`${SERVER}/?via=daily&daily=1`); await settle(); expect(c.startDaily).not.toHaveBeenCalled(); // the lesson first
    set({ settings: { ...useGame.getState().settings, tutorialDone: true } });
    links.opened(`${SERVER}/?via=daily&daily=1`); await settle(); expect(c.startDaily).toHaveBeenCalledTimes(1);
  });
  it('waits out a match, and the latest link wins', async () => {
    set({ screen: 'play' });
    const { links, c } = await start();
    links.opened(invite('1111')); links.opened(invite('2222')); await settle(); expect(c.seek).not.toHaveBeenCalled();
    set({ screen: 'result' }); await settle(); expect(c.seek).not.toHaveBeenCalled();
    set({ screen: 'title' }); await settle(); expect(c.seek.mock.calls).toEqual([[{ mode: 'friend', code: '2222' }]]);
    // Home only for a moment on the way elsewhere.
    set({ screen: 'play' }); links.opened(invite('3333')); await settle(); set({ screen: 'title' }); set({ screen: 'setup' }); await settle(); expect(c.seek).toHaveBeenCalledTimes(1);
  });
  it('takes the starting link and its echo once, and a new account hears of it', async () => {
    set({ screen: 'title' });
    const club = { via: null as string | null }, links = new AppLinks(SERVER, vault(), club as never, 'android'), c = game();
    links.opened(invite('1234')); await links.ready(c, invite('1234'));
    expect(c.seek).toHaveBeenCalledTimes(1); expect(club.via).toBe('invite');
  });
  it('ignores a starting link handed over again after the invitation ran out', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(1_000_000); set({ screen: 'title' });
    const store = vault(), first = await start(store, invite('1234')); expect(first.c.seek).toHaveBeenCalledTimes(1);
    first.links.opened(invite('5678')); await settle();
    vi.setSystemTime(1_000_000 + INVITE); expect((await start(store, invite('1234'))).c.seek).toHaveBeenCalledTimes(1);
    vi.setSystemTime(1_000_001 + INVITE); expect((await start(store, invite('1234'))).c.seek).not.toHaveBeenCalled();
    // A link tapped while the app runs is new, however often it has been used.
    const again = await start(store); again.links.opened(invite('1234')); await settle(); expect(again.c.seek).toHaveBeenCalledTimes(1);
  });
});
