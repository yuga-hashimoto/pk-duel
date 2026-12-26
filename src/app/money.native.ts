import { AdMob, AdmobConsentStatus, MaxAdContentRating, RewardAdPluginEvents, type AdmobConsentInfo } from '@capacitor-community/admob';
import { PRODUCT_CATEGORY, Purchases, PURCHASES_ERROR_CODE } from '@revenuecat/purchases-capacitor';
import { PRODUCTS, type ProductId } from '../core/shop';
import type { Keys, Money } from './money';

/** RevenueCat and AdMob, loaded in the apps only. */
export function nativeMoney(keys: Keys): Money {
  let who: string | null = null, ready: Promise<AdmobConsentInfo> | null = null;
  const signIn = async (account: string): Promise<void> => {
    if (who === null) await Purchases.configure({ apiKey: keys.rc, appUserID: account });
    else if (who !== account) await Purchases.logIn({ appUserID: account });
    who = account;
  };
  const products = async () => (await Purchases.getProducts({ productIdentifiers: PRODUCTS.map((p) => p.id), type: PRODUCT_CATEGORY.NON_SUBSCRIPTION })).products;
  /** Asked at the first video somebody wants to see, never at the start of the game. */
  const startAds = () => (ready ??= (async () => {
    let consent = await AdMob.requestConsentInfo();
    if (consent.status === AdmobConsentStatus.REQUIRED && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
    if ((await AdMob.trackingAuthorizationStatus()).status === 'notDetermined') await AdMob.requestTrackingAuthorization();
    await AdMob.initialize({ maxAdContentRating: MaxAdContentRating.Teen });
    return consent;
  })().catch((e: unknown) => { ready = null; throw e; }));

  return {
    shop: !!keys.rc, ads: !!keys.ad,
    async prices(account) {
      try { await signIn(account); return Object.fromEntries((await products()).map((p) => [p.identifier, p.priceString])) as Partial<Record<ProductId, string>>; } catch (e) { console.warn('prices', e); return {}; }
    },
    async buy(id, account) {
      try {
        await signIn(account); const product = (await products()).find((p) => p.identifier === id); if (!product) return 'failed';
        await Purchases.purchaseStoreProduct({ product }); return 'bought';
      } catch (e) {
        const x = e as { code?: unknown; userCancelled?: unknown };
        if (x.userCancelled || x.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return 'cancelled';
        console.warn('purchase', e); return 'failed';
      }
    },
    async watch(kind, account) {
      const listening: { remove(): Promise<void> }[] = [];
      try {
        await startAds();
        await AdMob.prepareRewardVideoAd({ adId: keys.ad, ssv: { userId: account, customData: kind } });
        let earned = false, closed: (v: boolean) => void = () => undefined;
        const done = new Promise<boolean>((r) => { closed = r; });
        listening.push(await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; }));
        listening.push(await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => closed(earned)));
        listening.push(await AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => closed(false)));
        // Resolves with the reward; closing early may leave it waiting for ever, so the window's closing decides.
        AdMob.showRewardVideoAd().then(() => { earned = true; }, () => closed(false));
        return await done;
      } catch (e) { console.warn('video', e); return false; }
      finally { for (const l of listening) void l.remove(); }
    },
    async privacyNeeded() { try { return String((await AdMob.requestConsentInfo()).privacyOptionsRequirementStatus) === 'REQUIRED'; } catch { return false; } },
    async privacy() { try { await AdMob.showPrivacyOptionsForm(); } catch (e) { console.warn('privacy', e); } },
  };
}
