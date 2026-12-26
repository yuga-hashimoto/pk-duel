import { adKind } from '../src/core/shop';
import type { Accounts } from './accounts';

/** Google's public keys for rewarded-ad callbacks. */
export const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
/** ms after which a callback no longer counts */
const STALE = 86_400_000;

const bytes = (base64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** An ECDSA signature arrives as DER; WebCrypto wants the two numbers side by side. */
function plain(der: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const out = new Uint8Array(64); let at = 2;
  if (der[0] !== 0x30) return null;
  for (const end of [32, 64]) {
    const length = der[at + 1]; if (der[at] !== 0x02 || !length) return null;
    let n = der.subarray(at + 2, at + 2 + length); at += 2 + length;
    while (n.length > 32 && n[0] === 0) n = n.subarray(1);
    if (n.length > 32) return null; out.set(n, end - n.length);
  }
  return out;
}

/** The fields of a callback that Google really signed, or null. `keys`: key id to public key, base64 SPKI. */
export async function verifySsv(query: string, keys: Readonly<Record<string, string>>): Promise<URLSearchParams | null> {
  const m = /^(.*)&signature=([\w-]+={0,2})&key_id=(\d+)$/.exec(query); if (!m) return null;
  const [, content, signature, keyId] = m as unknown as [string, string, string, string], key = keys[keyId]; if (!key) return null;
  try {
    const sig = plain(bytes(signature)); if (!sig) return null;
    const pub = await crypto.subtle.importKey('spki', bytes(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sig, new TextEncoder().encode(decodeURIComponent(content)))) ? new URLSearchParams(content) : null;
  } catch { return null; }
}

/** Books a watched video. False = not from Google. A signature from somebody else's ad unit is true but pays nothing: anybody can make AdMob call us. */
export async function adCallback(a: Accounts, query: string, keys: Readonly<Record<string, string>>, units: string, now = Date.now()): Promise<boolean> {
  const p = await verifySsv(query, keys); if (!p) return false;
  const id = p.get('user_id'), kind = adKind(p.get('custom_data')), tx = p.get('transaction_id');
  const ours = units.split(',').map((u) => u.trim()).filter(Boolean).includes(p.get('ad_unit') ?? '');
  if (ours && id && kind && tx && Math.abs(now - Number(p.get('timestamp'))) < STALE) a.adReward(id, kind, tx);
  return true;
}
