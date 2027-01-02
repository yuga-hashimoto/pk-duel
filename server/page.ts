import { readDare, type Dare } from '../src/core/arrival';
/** What search engines and chat previews read; the English texts are in index.html. The address is only known when somebody asks, so it is filled in here and not in the build. */
const JA = { title: 'ピケスタ - 体を読んで勝つ、3D PK対戦ゲーム', description: '相手の体を読んで、スワイプで蹴る・飛ぶ。世界の誰かや友だちと1対1で戦う、無料の3D PKゲーム。ダウンロードなしで、ブラウザですぐ遊べます。' };
/** The pages with a preview of their own. */
export const PAGES = ['/', '/about', '/ja'] as const;
export const isPage = (path: string): boolean => (PAGES as readonly string[]).includes(path);

export const speaksJapanese = (url: URL, accept: string | null): boolean => url.searchParams.get('hl') === 'ja' || (!url.searchParams.has('hl') && /^ja\b/i.test(accept ?? ''));
export const canonical = (url: URL): string => url.origin + url.pathname + (url.pathname === '/' && url.searchParams.get('hl') === 'ja' ? '?hl=ja' : '');

export function robots(origin: string): Response { return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
export function sitemap(origin: string): Response {
  const urls = ['/', '/?hl=ja', '/about', '/ja'].map((p) => `<url><loc>${origin}${p}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}

/** A challenge says its score in the chat where it lands. Fixed sentences and checked numbers only, never the query's own text. */
const dareText = ({ score }: Dare, ja: boolean) => ja
  ? { title: `挑戦状:相手は${score}/5 | ピケスタ`, description: '同じ5本で勝負。超えられる?' }
  : { title: `Challenge: they got ${score}/5 | PK Stars`, description: 'Same five kicks. Can you beat it?' };

/** Full addresses for the preview, and the start page's preview in Japanese for whoever reads it. */
export function dress(res: Response, url: URL, accept: string | null, app: string | null = null): Response {
  if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return res;
  const full = (attr: string) => ({ element(e: Element) { const v = e.getAttribute(attr); if (v) e.setAttribute(attr, new URL(v, `${url.origin}/`).href); } });
  const put = (attr: string, value: string) => ({ element(e: Element) { e.setAttribute(attr, value); } });
  let r = new HTMLRewriter().on('meta[property="og:image"]', full('content')).on('meta[name="twitter:image"]', full('content')).on('link[rel="alternate"]', full('href'))
    .on('link[rel="canonical"]', put('href', canonical(url))).on('meta[property="og:url"]', put('content', canonical(url)));
  // Safari's own banner for the app, once it is in the App Store.
  if (app) r = r.on('head', { element(e) { e.append(`<meta name="apple-itunes-app" content="app-id=${app}">`, { html: true }); } });
  // The build takes a link in index.html for a file of its own, so the start page gets these here.
  if (url.pathname === '/') r = r.on('head', { element(e) { e.append([`<link rel="canonical" href="${canonical(url)}">`, ...Object.entries({ en: '/', ja: '/?hl=ja', 'x-default': '/' }).map(([lang, to]) => `<link rel="alternate" hreflang="${lang}" href="${url.origin}${to}">`)].join(''), { html: true }); } });
  const ja = speaksJapanese(url, accept), dare = url.pathname === '/' ? readDare(url.searchParams.get('daily')) : null;
  // Chats that follow og:url would otherwise show the start page's preview in place of the challenge's.
  if (dare) r = r.on('meta[property="og:url"]', put('content', `${url.origin}/?daily=${dare.day}-${dare.score}${url.searchParams.get('hl') === 'ja' ? '&hl=ja' : ''}`));
  if (url.pathname === '/' && (ja || dare)) {
    const { title, description } = dare ? dareText(dare, ja) : JA;
    r = r.on('head > title', { element(e) { e.setInnerContent(title); } }).on('meta[property="og:title"]', put('content', title)).on('meta[name="description"]', put('content', description)).on('meta[property="og:description"]', put('content', description)).on('meta[property="og:locale"]', put('content', ja ? 'ja_JP' : 'en_US'));
  }
  const out = r.transform(res); if (url.pathname === '/') out.headers.append('vary', 'accept-language'); return out;
}
