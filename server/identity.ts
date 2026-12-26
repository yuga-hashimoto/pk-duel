import type { Provider } from '../src/core/social';

/** Checks the ID token that Google or Apple gave to a device. Nothing of it is kept but the user number `sub`. */
export interface Jwk extends JsonWebKey { kid: string }
export type KeySource = (provider: Provider) => Promise<readonly Jwk[]>;

const ISSUERS: Record<Provider, readonly string[]> = { google: ['accounts.google.com', 'https://accounts.google.com'], apple: ['https://appleid.apple.com'] };
const KEYS: Record<Provider, string> = { google: 'https://www.googleapis.com/oauth2/v3/certs', apple: 'https://appleid.apple.com/auth/keys' };
/** s of difference between clocks that is let through */
const SKEW = 60;

/** The providers' public keys, kept for an hour. */
export function keySource(fetcher: typeof fetch = (...a) => fetch(...a), now: () => number = Date.now): KeySource {
  const kept = new Map<Provider, { keys: readonly Jwk[]; until: number }>();
  return async (p) => {
    const hit = kept.get(p); if (hit && hit.until > now()) return hit.keys;
    const res = await fetcher(KEYS[p]); if (!res.ok) throw new Error(`keys of ${p}: ${res.status}`);
    const { keys } = (await res.json()) as { keys: Jwk[] }; kept.set(p, { keys, until: now() + 3_600_000 }); return keys;
  };
}

export const fromBase64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const toBase64 = (b: Uint8Array): string => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
const part = (s: string): Record<string, unknown> | null => { try { const v: unknown = JSON.parse(new TextDecoder().decode(fromBase64(s))); return v && typeof v === 'object' ? (v as Record<string, unknown>) : null; } catch { return null; } };
export const sha256 = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The user that this token names, or null. */
export async function verifyIdToken(token: string, o: { provider: Provider; audiences: readonly string[]; nonce: string; keys: KeySource; now: number }): Promise<string | null> {
  const parts = token.length < 6000 ? token.split('.') : [];
  if (parts.length !== 3) return null;
  const head = part(parts[0]!), claims = part(parts[1]!);
  if (!head || !claims || head.alg !== 'RS256') return null;
  const { iss, aud, sub, exp, nonce } = claims;
  if (typeof iss !== 'string' || !ISSUERS[o.provider].includes(iss) || typeof aud !== 'string' || !o.audiences.includes(aud)) return null;
  if (typeof sub !== 'string' || !sub || typeof exp !== 'number' || exp + SKEW < o.now / 1000) return null;
  if (typeof nonce !== 'string' || (nonce !== o.nonce && nonce !== (await sha256(o.nonce)))) return null;
  const jwk = (await o.keys(o.provider)).find((k) => k.kid === head.kid); if (!jwk) return null;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64(parts[2]!), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))) ? sub : null;
  } catch { return null; }
}

/** One-time words that tie a sign-in to a wish of this server. The one hub holds them in memory. */
export class Nonces {
  private readonly open = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}
  issue(): string {
    const t = this.now();
    if (this.open.size > 5000) for (const [k, until] of this.open) if (until < t || this.open.size > 5000) this.open.delete(k);
    const v = crypto.randomUUID(); this.open.set(v, t + 10 * 60_000); return v;
  }
  has(v: string): boolean { return (this.open.get(v) ?? 0) > this.now(); }
  spend(v: string): void { this.open.delete(v); }
}
