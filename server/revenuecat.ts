import type { Profile } from '../src/core/account';
import type { Accounts } from './accounts';

export interface Bought { tx: string; product: string }
const STORES = new Set(['app_store', 'play_store']);

/** The one-off purchases in RevenueCat's answer about a subscriber. `test`: also those of its Test Store, which cost nothing. */
export function purchasesOf(json: unknown, test: boolean): Bought[] {
  const all = (json as { subscriber?: { non_subscriptions?: Record<string, unknown> } } | null)?.subscriber?.non_subscriptions ?? {}, out: Bought[] = [];
  for (const [product, list] of Object.entries(all)) {
    if (!Array.isArray(list)) continue;
    for (const x of list as { id?: unknown; store?: unknown; store_transaction_id?: unknown }[]) {
      const tx = x.store_transaction_id ?? x.id;
      if (typeof tx === 'string' && (test || STORES.has(String(x.store)))) out.push({ tx, product });
    }
  }
  return out;
}

/** Asks RevenueCat what this account has bought and books what is new. Without a key nothing is sold. */
export async function syncPurchases(a: Accounts, id: string, key: string | undefined, test: boolean, fetcher: typeof fetch = fetch): Promise<Profile | null> {
  if (!key) return a.profile(id);
  const res = await fetcher(`https://api.revenuecat.com/v1/subscribers/${id}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`revenuecat ${res.status}`);
  return a.grant(id, purchasesOf(await res.json(), test));
}

/** RevenueCat tells of refunds; a one-off purchase that is taken back arrives as a cancellation. */
export function webhook(a: Accounts, body: unknown): void {
  const e = (body as { event?: { type?: unknown; transaction_id?: unknown } } | null)?.event;
  if (e?.type === 'CANCELLATION' && typeof e.transaction_id === 'string') a.refundPurchase(e.transaction_id);
}
