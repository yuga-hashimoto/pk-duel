import { PROVIDERS, type AuthConfig, type Provider } from '../src/core/social';
import type { ApiError } from '../src/core/account';
import type { Accounts } from './accounts';
import { refreshKey, revoke, type AppleKey } from './apple';
import { verifyIdToken, type KeySource, type Nonces } from './identity';
import type { Env } from './index';

export const authConfig = (env: Env): AuthConfig => ({ google: env.GOOGLE_WEB_CLIENT_ID ?? '', googleIos: env.GOOGLE_IOS_CLIENT_ID ?? '', apple: env.APPLE_SERVICE_ID ?? '' });
const audiences = (env: Env, p: Provider): string[] => (p === 'google' ? [env.GOOGLE_WEB_CLIENT_ID, env.GOOGLE_IOS_CLIENT_ID] : [env.APPLE_SERVICE_ID, env.APPLE_BUNDLE_ID]).filter((x): x is string => !!x);
const appleKey = (env: Env): AppleKey | null => (env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY ? { team: env.APPLE_TEAM_ID, id: env.APPLE_KEY_ID, pem: env.APPLE_PRIVATE_KEY } : null);
const fail = (why: ApiError, status: number) => Response.json({ error: why }, { status });

export interface AuthDeps { accounts: Accounts; env: Env; nonces: Nonces; keys: KeySource }

/** `me`: the account of the asking device, if it has one. */
export async function login({ accounts, env, nonces, keys }: AuthDeps, me: string | null, b: Record<string, unknown>, origin: string): Promise<Response> {
  const provider = PROVIDERS.find((p) => p === b.provider), { idToken, nonce, code } = b;
  if (!provider || typeof idToken !== 'string' || typeof nonce !== 'string' || !nonces.has(nonce)) return fail('bad', 400);
  const sub = await verifyIdToken(idToken, { provider, audiences: audiences(env, provider), nonce, keys, now: Date.now() });
  if (!sub) return fail('bad', 400);
  const r = await accounts.signIn(provider, sub, me, b.switching === true);
  if (r === 'linked' || r === 'switch') return fail(r, 409); // the word stays good: the same token comes again with `switching`
  nonces.spend(nonce);
  const key = appleKey(env);
  if (provider === 'apple' && key && typeof code === 'string' && code.length < 500) {
    // The app's codes belong to the bundle id, the web's to the service id and its page.
    const web = b.web === true, client = web ? env.APPLE_SERVICE_ID : env.APPLE_BUNDLE_ID;
    if (client) try { const refresh = await refreshKey(key, client, code, web ? origin : null); if (refresh) accounts.social.keepRefresh(provider, sub, `${client} ${refresh}`); } catch (e) { console.error('apple', e); }
  }
  return Response.json({ profile: accounts.profile(r.id), token: r.token });
}

export async function deleteAccount({ accounts, env }: AuthDeps, me: string): Promise<Response> {
  const key = appleKey(env);
  if (key) for (const kept of accounts.social.refreshKeys(me, 'apple')) { const [client, refresh] = kept.split(' '); try { if (client && refresh) await revoke(key, client, refresh); } catch (e) { console.error('apple', e); } }
  accounts.erase(me); return Response.json({ ok: true });
}
