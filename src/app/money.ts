import { create } from 'zustand';
import type { AdKind, ProductId } from '../core/shop';

export type Bought = 'bought' | 'cancelled' | 'failed';
/** The stores and the videos. Only the apps have them; `account`: whom a purchase or a reward belongs to. */
export interface Money {
  /** something can be bought here */ readonly shop: boolean; /** videos can be watched here */ readonly ads: boolean;
  /** the stores' own price tags */ prices(account: string): Promise<Partial<Record<ProductId, string>>>;
  buy(id: ProductId, account: string): Promise<Bought>;
  /** Shows one video. True = watched far enough for its reward. */
  watch(kind: AdKind, account: string): Promise<boolean>;
  /** Where the law asks for a way to change the answer about ads. */
  privacyNeeded(): Promise<boolean>;
  privacy(): Promise<void>;
}
export const NO_MONEY: Money = { shop: false, ads: false, prices: async () => ({}), buy: async () => 'failed', watch: async () => false, privacyNeeded: async () => false, privacy: async () => undefined };
export const useMoney = create<{ money: Money }>()(() => ({ money: NO_MONEY }));

/** `rc`: RevenueCat's public key for the platform. `ad`: the rewarded ad unit. Both are part of every built app anyway. */
export interface Keys { rc: string; ad: string }
const TEST_UNIT: Readonly<Record<string, string>> = { ios: 'ca-app-pub-3940256099942544/1712485313', android: 'ca-app-pub-3940256099942544/5224354917' };
export function keysOf(platform: string, env: Readonly<Record<string, unknown>>): Keys {
  const read = (name: string) => (typeof env[name] === 'string' ? (env[name] as string) : '');
  if (platform !== 'ios' && platform !== 'android') return { rc: '', ad: '' };
  const P = platform.toUpperCase();
  return { rc: read(`VITE_RC_${P}`), ad: env.VITE_AD_TEST === '1' ? TEST_UNIT[platform]! : read(`VITE_AD_${P}`) };
}
