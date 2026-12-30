import { CATALOG_HEADER } from '../src/core/catalog';
import { wellKnown, type AppIds } from './appLinks';
import { appStoreId, guide, storeFor, type Stores } from './guide';
import { Hub } from './hub';
import type { Judge } from './moderation';
import { dress, isPage, robots, sitemap, speaksJapanese } from './page';
import { Room } from './room';

export { Hub, Room };
export interface Env extends AppIds, Stores {
  HUB: DurableObjectNamespace<Hub>; ROOM: DurableObjectNamespace<Room>; ASSETS: Fetcher;
  /** RevenueCat: a key that may read subscribers, and the word its webhook says. Without them nothing is sold or refunded. */
  REVENUECAT_KEY?: string; REVENUECAT_HOOK?: string; /** "1": purchases of RevenueCat's Test Store count, which cost nothing */ TEST_STORE?: string;
  /** our rewarded ad units, the numbers after the slash, comma separated */ ADMOB_UNITS?: string;
  /** looks at uploaded photos */ AI?: Judge; /** 'off' only for tests on one's own machine */ MODERATION?: string;
  GOOGLE_WEB_CLIENT_ID?: string; GOOGLE_IOS_CLIENT_ID?: string; APPLE_SERVICE_ID?: string; APPLE_BUNDLE_ID?: string;
  /** secrets */ APPLE_TEAM_ID?: string; APPLE_KEY_ID?: string; APPLE_PRIVATE_KEY?: string; ADMIN_KEY?: string;
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': `authorization, content-type, x-admin-key, ${CATALOG_HEADER}`, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };

/** Serves the game itself, passes /api to the one hub and /api/room/<id> to the match. */
export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/robots.txt') return robots(url.origin);
    if (url.pathname === '/sitemap.xml') return sitemap(url.origin);
    const proof = wellKnown(url.pathname, env); if (proof) return proof;
    if (!url.pathname.startsWith('/api/')) {
      const store = storeFor(url, req.headers.get('user-agent'), env), accept = req.headers.get('accept-language');
      // Asked without the browser's cache headers, so that the guide is never answered with "not modified".
      const res = await env.ASSETS.fetch(store ? new Request(url, { method: req.method }) : req);
      if (!isPage(url.pathname)) return res;
      const page = dress(res, url, accept, appStoreId(env));
      return store ? guide(page, url, store, speaksJapanese(url, accept)) : page;
    }
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const room = /^\/api\/room\/([0-9a-f]{64})$/.exec(url.pathname);
    const res = room ? await env.ROOM.get(env.ROOM.idFromString(room[1]!)).fetch(req) : await env.HUB.get(env.HUB.idFromName('hub')).fetch(req);
    if (res.webSocket) return res;
    const out = new Response(res.body, res); for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v); if (!out.headers.has('cache-control')) out.headers.set('cache-control', 'no-store');
    return out;
  },
} satisfies ExportedHandler<Env>;
