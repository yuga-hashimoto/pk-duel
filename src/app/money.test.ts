import { describe, expect, it } from 'vitest';
import type { Profile } from '../core/account';
import { Club, NEWCOMER, type Vault } from './club';
import { keysOf } from './money';

describe('keys', () => {
  const env = { VITE_RC_IOS: 'appl_x', VITE_AD_IOS: 'ca-app-pub-1/2', VITE_RC_ANDROID: 'goog_x' };
  it('sell and show nothing on the web or without keys', () => {
    expect(keysOf('web', env)).toEqual({ rc: '', ad: '' }); expect(keysOf('ios', {})).toEqual({ rc: '', ad: '' }); expect(keysOf('android', env)).toEqual({ rc: 'goog_x', ad: '' });
  });
  it('take each platform’s own, and Google’s test unit when asked to', () => {
    expect(keysOf('ios', env)).toEqual({ rc: 'appl_x', ad: 'ca-app-pub-1/2' });
    expect(keysOf('ios', { ...env, VITE_AD_TEST: '1' }).ad).toBe('ca-app-pub-3940256099942544/1712485313'); expect(keysOf('android', { VITE_AD_TEST: '1' }).ad).toBe('ca-app-pub-3940256099942544/5224354917');
  });
});

/** A server that answers from a list of profiles, one after the other. */
function server(...states: Partial<Profile>[]) {
  const asked: string[] = [], kept = new Map<string, unknown>(), vault: Vault = { load: async (k) => kept.get(k), save: async (k, v) => void kept.set(k, v) };
  let at = 0;
  const fetcher = (async (url: string) => { const path = url.split('/api/')[1]!; asked.push(path); const p = { ...NEWCOMER, id: 'me', ...states[Math.min(at++, states.length - 1)] }; return Response.json(path === 'join' ? { token: 't', profile: p } : path === 'login' ? { profile: p } : p); }) as typeof fetch;
  return { asked, kept, club: new Club(vault, fetcher) };
}

describe('the club and money', () => {
  it('reads purchases at every sign-in where something is sold', async () => {
    const off = server({}); await off.club.connect(); expect(off.asked).toEqual(['join']);
    const on = server({}); on.club.sells = true; await on.club.connect(); expect(on.asked).toEqual(['join', 'sync']);
  });
  it('waits for the reward of a video until it shows up, and not for ever', async () => {
    const left = (coins: number) => ({ adsLeft: { coins, draw: 3 } });
    const come = server(left(5), left(5), left(4)); await come.club.connect(); expect(await come.club.awaitAd('coins', 5, 5, 0)).toBe(true); expect(come.asked).toEqual(['join', 'me', 'me']);
    const never = server(left(5)); await never.club.connect(); expect(await never.club.awaitAd('coins', 5, 3, 0)).toBe(false); expect(never.asked).toEqual(['join', 'me', 'me', 'me']);
  });
  it('books what was bought before a sign-in can leave the account behind', async () => {
    const s = server({ name: 'x', gems: 5 }); await s.club.connect(); s.asked.length = 0; s.club.sells = true; await s.club.signIn({ provider: 'google', idToken: 'x', nonce: 'n' }, false); expect(s.asked).toEqual(['sync', 'login']);
  });
});
