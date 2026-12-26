import { describe, expect, it } from 'vitest';
import { clientSecret, refreshKey, revoke, type AppleKey } from './apple';

const make = async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----\n`;
  return { pair, key: { team: 'TEAM', id: 'KID', pem } satisfies AppleKey };
};
const fake = (reply: object, ok = true) => { const asked: { url: string; form: URLSearchParams }[] = []; return { asked, fetcher: (async (url: string, o: RequestInit) => { asked.push({ url, form: o.body as URLSearchParams }); return new Response(JSON.stringify(reply), { status: ok ? 200 : 400 }); }) as unknown as typeof fetch }; };

describe('Apple', () => {
  it('signs a short-lived secret with the developer key', async () => {
    const { pair, key } = await make(), now = Date.parse('2026-12-26T00:00:00Z'), [h, c, s] = (await clientSecret(key, 'app.pkduel.game', now)).split('.') as [string, string, string];
    const read = (v: string) => JSON.parse(Buffer.from(v, 'base64url').toString()) as Record<string, unknown>;
    expect(read(h)).toEqual({ alg: 'ES256', kid: 'KID' }); expect(read(c)).toMatchObject({ iss: 'TEAM', sub: 'app.pkduel.game', aud: 'https://appleid.apple.com', iat: now / 1000, exp: now / 1000 + 300 });
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${c}`))).toBe(true);
  });
  it('turns a code into a key, and takes the key back', async () => {
    const { key } = await make(), a = fake({ refresh_token: 'r-1' });
    expect(await refreshKey(key, 'svc', 'code-1', 'https://example.test/', a.fetcher)).toBe('r-1');
    expect(a.asked[0]!.url).toBe('https://appleid.apple.com/auth/token'); expect(a.asked[0]!.form.get('redirect_uri')).toBe('https://example.test/'); expect(a.asked[0]!.form.get('code')).toBe('code-1');
    const b = fake({}); expect(await revoke(key, 'svc', 'r-1', b.fetcher)).toBe(true); expect(b.asked[0]!.form.get('token')).toBe('r-1');
    expect(await refreshKey(key, 'svc', 'bad', null, fake({}, false).fetcher)).toBeNull();
  });
});
