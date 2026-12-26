# Monetization Implementation Plan

> Executed in this session by Claude (no dsh, no subagents). TDD: each task's tests are written and seen failing first.

**Goal:** Opt-in rewarded ads, a season pass and a paid currency (gems) in the iOS and Android apps.

**Architecture:** The server (Durable Object) grants everything: purchases are read back from RevenueCat, ad rewards arrive as signed AdMob callbacks. The app only starts purchases and shows ads, behind one `Money` interface that does nothing on the web or without keys.

**Tech Stack:** `@capacitor-community/admob` 9.x, `@revenuecat/purchases-capacitor` 15.x, Cloudflare Workers, React.

**Spec:** `docs/superpowers/specs/2026-12-26-monetization-design.md`

## Global Constraints

- No forced ads of any kind. Consent and tracking prompts appear only when somebody first chooses to watch.
- Gems are never staked and never become coins; whatever a paid thing pays back is paid in gems.
- Web and PWA: no ads, no purchase buttons.
- API changes are additive; old apps keep working (`PROTOCOL` unchanged).
- No secrets in the repository.

## Review Focus

- The same purchase or ad callback arrives twice, or two sync calls run at once: granted once.
- A validly signed AdMob callback from somebody else's ad unit: refused.
- Store purchase succeeded but the sync request failed: granted at the next sign-in.
- The player closes the ad early or no ad is available: no reward, no stuck button.
- A purchase arrives for a deleted or unknown account, or an unknown product: ignored, not an error.

### Task 1: Rules of money (`src/core/shop.ts`)

**Produces:** `PRODUCTS` (`pkduel.pass` 800, `pkduel.gems120` 160, `pkduel.gems650` 800, `pkduel.gems1400` 1600, `pkduel.gems3000` 3200; yen), `ProductId`, `productOf(id: unknown)`, `AD = { coins: { value: 100, perDay: 5 }, draw: { value: 1, perDay: 3 } }`, `AdKind = 'coins' | 'draw'`, `PASS: readonly Rarity[]` (20 card gifts, one per road step), `Age = '' | 'u16' | 'u18' | 'adult'`, `overLimit(age: Age, spent: number, yen: number): boolean` (u16 5000, u18 20000 per month).

- [ ] Tests in `src/core/shop.test.ts`: limits at the boundary (5000 allowed, 5001 not), `PASS.length === ROAD.length`, unknown product is null.

### Task 2: Accounts grant and spend (`server/accounts.ts`)

**Produces:** columns `gems, pass, pass_taken, ads, ad_draws, singles, age, spent, spent_month`; tables `purchases(tx, player, product, at, refunded)`, `adviews(tx, player, at)`. `Profile` gains `gems, pass: boolean, passTaken, adsLeft: { coins, draw }, singles, age, spent`. Methods: `grant(id, list: {tx, product}[]): Profile`, `refundPurchase(tx): void`, `adReward(id, kind, tx): boolean` (the draw video gives a free single draw, used before coins or gems), `setAge(id, band): boolean`, `remove(id): void`; `draw/buy/train` take `pay: 'coins' | 'gems'`; `road()` also pays the pass track.

- [ ] Tests in `server/money.test.ts`: grant once per tx; pass for this season, a second one covers the next; gem draw takes gems only and pays maxed doubles in gems; coins cannot be bought with gems anywhere; pass track pays only when bought, also at season's end; five coin videos and three draw videos a day, counted apart, replayed tx refused; refund takes gems back; removed account cannot sign in.

### Task 3: Outside callers (`server/revenuecat.ts`, `server/admob.ts`, `server/hub.ts`)

**Produces:** `purchasesOf(json, allowTest): {tx, product}[]`; `verifySsv(query: string, keys): Promise<URLSearchParams | null>` (ECDSA P-256 over everything before `&signature=`, DER to raw); routes `POST /api/sync`, `GET /api/admob` (no login), `POST /api/revenuecat` (header secret), `POST /api/age`, `POST /api/delete`; env `REVENUECAT_KEY`, `REVENUECAT_HOOK`, `ADMOB_UNITS` (our ad unit numbers, comma separated).

- [ ] Tests in `server/admob.test.ts` with a generated key pair: good signature passes; changed query, unknown key id, foreign ad unit refused. `server/revenuecat.test.ts`: reads `non_subscriptions`, drops test-store purchases unless allowed.

### Task 4: The app (`src/app/money.ts`, `src/app/money.native.ts`, `src/app/club.ts`)

**Produces:** `interface Money { shop: boolean; ads: boolean; prices(): Promise<Partial<Record<ProductId,string>>>; buy(id, account): Promise<'bought'|'cancelled'|'failed'>; watch(account): Promise<boolean>; }`, `NO_MONEY`; `Club.sync()`, `Club.awaitAd(kind, before: number)`, `watch(account, kind)`, `Club.setAge(band)`, `Club.remove()`, `pay` argument on `draw/train/buy`. Build keys `VITE_RC_IOS`, `VITE_RC_ANDROID`, `VITE_AD_IOS`, `VITE_AD_ANDROID`; a missing ad unit falls back to Google's test unit only in dev builds.

- [ ] Tests in `src/app/money.test.ts`: web and missing keys give `NO_MONEY`; `awaitAd` stops when the reward shows up and gives up after its tries; sync runs after sign-in when a shop exists.

### Task 5: Screens (`src/ui/Shop.tsx`, `Road.tsx`, `Team.tsx`, `Menus.tsx`, `Reports.tsx`, `src/i18n/club.ts`)

- [ ] Shop: two ad buttons (`+100` coins, one free draw; n left each), gem packs, gem purse, pay-with-gems choice where coins are asked, age question before the first purchase. Road: pass column and buy button. Home without coins: offer the ad. Settings: delete account, legal links, ad privacy choices.
- [ ] e2e: on the web the shop shows no purchase and no ad button; settings can delete the account.

### Task 6: Native projects, pages, documents

- [ ] Android: AdMob app id meta-data, `launchMode="singleTop"`. iOS: `GADApplicationIdentifier`, `SKAdNetworkItems`, `NSUserTrackingUsageDescription`. `npx cap sync`, both debug builds pass.
- [ ] `public/legal/{privacy,terms,commerce}.html`, `public/app-ads.txt`; the public build keys are in `.env.store` (`npm run sync:store`; CI builds sell nothing); README, DESIGN, RIVALS and release notes say what is sold.

### Task 7: Consoles (browser)

- [ ] AdMob: apps for iOS and Android, one rewarded unit each with the server callback address, consent message.
- [ ] RevenueCat: project, both apps, products. Needs the user's sign-in.
- [ ] App Store Connect and Play Console products. Needs sign-in and the agreements the user has to accept.

### Task 8: Verify

- [ ] `npm run lint && npm run typecheck && npm test && npm run build && npm run e2e`, Android and iOS builds, try the shop in the simulator, then `/verify` and commit.
