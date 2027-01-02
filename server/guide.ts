/** A phone that came by a link and can get the app is shown the way to its store instead of the game. */
import { readArrival, type Arrival, type Via } from '../src/core/arrival';

export interface Stores { /** the App Store number; empty until the app is released */ APP_STORE_ID?: string; /** "1": released on Google Play */ PLAY_STORE?: string }
export const appStoreId = (env: Stores): string | null => (/^\d{6,12}$/.test(env.APP_STORE_ID ?? '') ? env.APP_STORE_ID! : null);

// Preview and search robots get the normal page, also when they pose as a phone. "Line/" alone is a person in LINE's browser, and Cubot makes phones.
const ROBOT = /(?<!cu)bot|crawl|spider|slurp|facebookexternalhit|line-poker|preview|embedly|whatsapp|inspectiontool|google-|lighthouse/i;

/** The store link for this visit, or null to play in the browser as before. */
export function storeFor(url: URL, agent: string | null, env: Stores): string | null {
  const { via } = readArrival(url.search), ua = agent ?? '';
  if (url.pathname !== '/' || !via || url.searchParams.get('web') === '1' || ROBOT.test(ua)) return null;
  // iPadOS Safari calls itself a Mac, so it counts as a desktop here; the Safari banner covers it.
  if (/iPhone|iPad|iPod/.test(ua)) { const id = appStoreId(env); return id && `https://apps.apple.com/app/id${id}?ct=${via}&mt=8`; }
  if (/Android/.test(ua) && env.PLAY_STORE === '1') return `https://play.google.com/store/apps/details?id=app.pkduel.game&referrer=${encodeURIComponent(`utm_source=link&utm_campaign=${via}`)}`;
  return null;
}

/** The same link, rebuilt from the checked values only, which asks for the game in the browser. */
export function webLink(url: URL): string {
  const { via, code, daily, dare } = readArrival(url.search) as Arrival & { via: Via }, q = new URLSearchParams({ via }), hl = url.searchParams.get('hl');
  if (code) q.set('friend', code); else if (dare) q.set('daily', `${dare.day}-${dare.score}`); else if (daily) q.set('daily', '1');
  if (hl === 'ja' || hl === 'en') q.set('hl', hl);
  q.set('web', '1');
  return `/?${q}`;
}

const attr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export function guideBody(url: URL, store: string, ja: boolean): string {
  const { code, dare } = readArrival(url.search), apple = store.startsWith('https://apps.apple.com/');
  const say = dare ? (ja ? `挑戦状が届いています。相手は${dare.score}/5` : `You have been challenged: they got ${dare.score}/5`)
    : code ? (ja ? '友だちから招待が届いています' : 'A friend invites you to a match')
    : ja ? 'アプリでPK対戦' : 'Play the shootout in the app';
  const get = apple ? (ja ? 'App Storeで入手' : 'Get it on the App Store') : ja ? 'Google Playで入手' : 'Get it on Google Play';
  return `<main><img src="/og.jpg" width="1200" height="630" alt="PK Stars"><div><h1>${say}</h1><a class="get" href="${attr(store)}">${get}</a>`
    + `<p>${ja ? '入れたら、このリンクをもう一度開いてください。' : 'After installing, open this link again.'}</p><a class="web" href="${attr(webLink(url))}">${ja ? 'ブラウザで続ける' : 'Continue in the browser'}</a></div></main>`;
}

const STYLE = `<style>html,body{margin:0;background:#070b14;color:#f3f6fb;font:400 16px/1.6 system-ui,sans-serif}
main{box-sizing:border-box;min-height:100vh;min-height:100dvh;max-width:480px;margin:0 auto;padding:16px;display:grid;align-content:center;gap:16px;text-align:center}
img{display:block;width:100%;height:auto;border-radius:12px}h1,p{text-wrap:balance;word-break:auto-phrase}h1{margin:0 0 16px;font-size:22px;line-height:1.4}p{margin:12px 0;color:#a5b0c4}
a{display:flex;align-items:center;justify-content:center;min-height:44px}.get{min-height:56px;border-radius:8px;background:#c8ff2e;color:#070b14;font-weight:700;font-size:18px;text-decoration:none}.web{color:#a5b0c4;font-size:14px}
@media (orientation:landscape) and (max-height:520px){main{max-width:860px;grid-template-columns:1fr 1fr;align-items:center}}</style>`;

/** The dressed start page, so the preview tags stay as they are, with the game taken out. */
export function guide(res: Response, url: URL, store: string, ja: boolean): Response {
  if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return res;
  const drop = { element(e: Element) { e.remove(); } };
  const out = new HTMLRewriter().on('script', drop).on('style', drop).on('link[rel="stylesheet"]', drop).on('link[rel="modulepreload"]', drop).on('link[rel="manifest"]', drop)
    .on('html', { element(e) { e.setAttribute('lang', ja ? 'ja' : 'en'); } })
    .on('meta[name="viewport"]', { element(e) { e.setAttribute('content', 'width=device-width, initial-scale=1'); } })
    .on('head', { element(e) { e.append(STYLE, { html: true }); } })
    .on('body', { element(e) { e.setInnerContent(guideBody(url, store, ja), { html: true }); } })
    .transform(res);
  out.headers.delete('etag'); out.headers.delete('last-modified');
  out.headers.set('cache-control', 'no-store'); out.headers.set('vary', 'user-agent, accept-language');
  return out;
}
