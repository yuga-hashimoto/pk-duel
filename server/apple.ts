import { fromBase64 } from './identity';

/** Apple wants the sign-in taken back when an account is deleted. This needs a key from the developer account; without it nothing happens. */
export interface AppleKey { team: string; id: string; /** the .p8 file as it is */ pem: string }

const url = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s: string): string => url(new TextEncoder().encode(s));

export async function clientSecret(key: AppleKey, client: string, now: number): Promise<string> {
  const der = fromBase64(key.pem.replace(/-----[^-]+-----|\s/g, ''));
  const signer = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), iat = Math.floor(now / 1000);
  const body = `${text(JSON.stringify({ alg: 'ES256', kid: key.id }))}.${text(JSON.stringify({ iss: key.team, iat, exp: iat + 300, aud: 'https://appleid.apple.com', sub: client }))}`;
  return `${body}.${url(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(body))))}`;
}

async function ask(path: 'token' | 'revoke', key: AppleKey, client: string, form: Record<string, string>, fetcher: typeof fetch): Promise<Response> {
  return fetcher(`https://appleid.apple.com/auth/${path}`, { method: 'POST', body: new URLSearchParams({ client_id: client, client_secret: await clientSecret(key, client, Date.now()), ...form }) });
}
/** The code of a fresh sign-in, turned into the key that can take it back later. `redirect` only for the web. */
export async function refreshKey(key: AppleKey, client: string, code: string, redirect: string | null, fetcher: typeof fetch = (...a) => fetch(...a)): Promise<string | null> {
  const res = await ask('token', key, client, { grant_type: 'authorization_code', code, ...(redirect ? { redirect_uri: redirect } : {}) }, fetcher);
  return res.ok ? (((await res.json()) as { refresh_token?: string }).refresh_token ?? null) : null;
}
export async function revoke(key: AppleKey, client: string, refresh: string, fetcher: typeof fetch = (...a) => fetch(...a)): Promise<boolean> {
  return (await ask('revoke', key, client, { token: refresh, token_type_hint: 'refresh_token' }, fetcher)).ok;
}
