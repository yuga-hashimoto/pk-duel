import { CATALOG_HEADER, CATALOG_REVISION } from '../core/catalog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Club, ClubError, NEWCOMER, useClub, type Vault } from './club';

const profile = (p: object) => ({ ...NEWCOMER, news: {}, ...p });
let kept: Map<string, unknown>, asked: { path: string; token: string; body: Record<string, unknown> }[];
const vault: Vault = { load: async (k) => kept.get(k), save: async (k, v) => { kept.set(k, v); } };
/** Answers by path; a reply is [status, body]. */
const club = (reply: (path: string, token: string, body: Record<string, unknown>) => [number, unknown]) => new Club(vault, (async (url: string, o: RequestInit) => {
  const path = url.replace('/api/', ''), token = ((o.headers as Record<string, string>).authorization ?? '').replace('Bearer ', ''), body = o.body ? (JSON.parse(o.body as string) as Record<string, unknown>) : {};
  asked.push({ path, token, body }); const [status, json] = reply(path, token, body); return new Response(JSON.stringify(json), { status });
}) as unknown as typeof fetch);
beforeEach(() => { kept = new Map([['token', 'old']]); asked = []; useClub.getState().set({ profile: NEWCOMER, net: 'idle' }); });
const credential = { provider: 'google', idToken: 't', nonce: 'n' } as const;

describe('account on this device', () => {
  it('moves to the account of the sign-in', async () => {
    const c = club((path) => (path === 'me' ? [200, profile({ id: 'guest' })] : [200, { token: 'new', profile: profile({ id: 'mine', linked: ['google'] }) }]));
    await c.open(); await c.connect(); await c.signIn(credential, false);
    expect(c.token).toBe('new'); expect(kept.get('token')).toBe('new'); expect(useClub.getState().profile.id).toBe('mine'); expect(asked.at(-1)!.body).toMatchObject({ ...credential, switching: false });
  });
  it('passes on that there is something to lose', async () => {
    const c = club((path) => (path === 'me' ? [200, profile({ id: 'guest' })] : [409, { error: 'switch' }]));
    await c.open(); await c.connect(); await expect(c.signIn(credential, false)).rejects.toEqual(new ClubError('switch')); expect(c.token).toBe('old');
  });
  it('starts over after signing out or deleting', async () => {
    for (const leave of ['signOut', 'deleteAccount'] as const) {
      kept = new Map([['token', 'old']]); asked = [];
      const c = club((path) => (path === 'join' ? [200, { token: 'guest', profile: profile({ id: 'g' }) }] : path === 'me' ? [200, profile({ id: 'mine', name: 'Me', coins: 9 })] : [200, { ok: true }]));
      await c.open(); await c.connect(); await c[leave]();
      expect(c.token, leave).toBe('guest'); expect(useClub.getState().profile.id).toBe('g'); expect(asked.at(-1)).toMatchObject({ path: 'join', token: '', body: { name: '' } });
    }
  });
  it('stays signed in when signing out does not reach the server', async () => {
    const c = club((path) => (path === 'me' ? [200, profile({ id: 'mine' })] : [500, { error: 'busy' }]));
    await c.open(); await c.connect(); await expect(c.signOut()).rejects.toBeInstanceOf(ClubError); expect(c.token).toBe('old');
  });
  it('starts over when the account was deleted elsewhere, and only then', async () => {
    const gone = club((path) => (path === 'join' ? [200, { token: 'guest', profile: profile({ id: 'g' }) }] : [401, { error: 'gone' }]));
    await gone.open(); expect(await gone.connect()).toBe(true); expect(gone.token).toBe('guest');
    kept = new Map([['token', 'old']]); const other = club(() => [401, { error: 'auth' }]); await other.open(); expect(await other.connect()).toBe(false); expect(other.token).toBe('old');
  });
});

it('shows a successful fresh join immediately while local token persistence is still pending',async()=>{
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve;}),saved:string[]=[];
  const slowVault:Vault={load:async()=>undefined,save:async(key,value)=>{
    saved.push(key);kept.set(key,value);
    if(key==='token')await pending;
  }};
  const c=new Club(slowVault,(async()=>Response.json({token:'test-token',profile:profile({id:'fresh',name:'Guest'})})) as typeof fetch);
  await c.open();
  const connecting=c.connect();let finished=false;void connecting.then(()=>{finished=true;});
  try{
    await vi.waitFor(()=>expect(useClub.getState().net).toBe('online'),{timeout:250});
    expect(useClub.getState().profile.id).toBe('fresh');expect(c.token).toBe('test-token');
    expect(saved).toEqual(['token','club']);expect(finished).toBe(false);
    expect(c.connect()).toBe(connecting);
  }finally{release();await connecting;}
  expect(finished).toBe(true);expect(kept.get('token')).toBe('test-token');
});

it('sends the exact catalog automatically and preserves the token and cached team on an outdated response',async()=>{
  const cached=profile({id:'cached',name:'Cached',coins:700});
  kept.set('club',cached);
  const fetcher=vi.fn(async (_url:string, options:RequestInit)=>{
    expect(new Headers(options.headers).get(CATALOG_HEADER)).toBe(CATALOG_REVISION);
    return Response.json({error:'old'},{status:409});
  });
  const c=new Club(vault,fetcher as unknown as typeof fetch);
  await c.open();expect(await c.connect()).toBe(false);
  expect(useClub.getState().net).toBe('old');expect(useClub.getState().profile).toEqual(cached);
  expect(c.token).toBe('old');expect(kept.get('token')).toBe('old');
  expect(fetcher).toHaveBeenCalledTimes(1);
  fetcher.mockResolvedValueOnce(Response.json(cached));
  expect(await c.connect()).toBe(true);expect(useClub.getState().net).toBe('online');
  expect(c.token).toBe('old');expect(fetcher).toHaveBeenCalledTimes(2);
});

it('does not report an online connection when a post-login catalog sync is rejected',async()=>{
  const c=club(path=>path==='me'?[200,profile({id:'cached'})]:[409,{error:'old'}]);
  c.sells=true;await c.open();expect(await c.connect()).toBe(false);
  expect(useClub.getState().net).toBe('old');expect(c.token).toBe('old');
  expect(asked.map(x=>x.path)).toEqual(['me','sync']);
});
