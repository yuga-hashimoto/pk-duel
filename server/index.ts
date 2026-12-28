import { CATALOG_HEADER } from '../src/core/catalog';
import { Hub } from './hub';
import type { Judge } from './moderation';
import { preview } from './preview';
import { Room } from './room';

export { Hub, Room };
export interface Env {
  HUB: DurableObjectNamespace<Hub>; ROOM: DurableObjectNamespace<Room>; ASSETS: Fetcher;
  /** RevenueCat: a key that may read subscribers, and the word its webhook says. Without them nothing is sold or refunded. */
  REVENUECAT_KEY?: string; REVENUECAT_HOOK?: string; /** "1": purchases of RevenueCat's Test Store count, which cost nothing */ TEST_STORE?: string;
  /** our rewarded ad units, the numbers after the slash, comma separated */ ADMOB_UNITS?: string;
  /** looks at uploaded photos */ AI?: Judge; /** 'off' only for tests on one's own machine */ MODERATION?: string;
  GOOGLE_WEB_CLIENT_ID?: string; GOOGLE_IOS_CLIENT_ID?: string; APPLE_SERVICE_ID?: string; APPLE_BUNDLE_ID?: string;
  /** secrets */ APPLE_TEAM_ID?: string; APPLE_KEY_ID?: string; APPLE_PRIVATE_KEY?: string; ADMIN_KEY?: string;
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': `authorization, content-type, x-admin-key, ${CATALOG_HEADER}`, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };

/** The front page with absolute preview addresses, and the words of the link it was opened with. */
function frontPage(res: Response, url: URL): Response {
  // HEAD and "not modified" answers have nothing to rewrite.
  if (!res.body || !res.headers.get('content-type')?.includes('text/html')) return res;
  const { query, text } = preview(url.search), set = (value: string) => ({ element: (e: Element) => { e.setAttribute('content', value); } });
  const page = new HTMLRewriter().on('meta[property="og:image"], meta[name="twitter:image"]', set(`${url.origin}/og.jpg`)).on('meta[property="og:url"]', set(`${url.origin}/${query}`));
  if (text) page.on('title', { element: (e) => { e.setInnerContent(text.title); } }).on('meta[property="og:title"], meta[name="twitter:title"]', set(text.title)).on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', set(text.description));
  return page.transform(res);
}

/** Serves the game itself, passes /api to the one hub and /api/room/<id> to the match. */
export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/') return frontPage(await env.ASSETS.fetch(req), url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const room = /^\/api\/room\/([0-9a-f]{64})$/.exec(url.pathname);
    const res = room ? await env.ROOM.get(env.ROOM.idFromString(room[1]!)).fetch(req) : await env.HUB.get(env.HUB.idFromName('hub')).fetch(req);
    if (res.webSocket) return res;
    const out = new Response(res.body, res); for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v); if (!out.headers.has('cache-control')) out.headers.set('cache-control', 'no-store');
    return out;
  },
} satisfies ExportedHandler<Env>;
