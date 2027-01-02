/** Where a new player came from: only the kind of link, never who sent it. */
export const VIAS = ['share', 'daily', 'image', 'invite', 'dare'] as const;
export type Via = (typeof VIAS)[number];
export const viaOf = (v: unknown): Via | null => VIAS.find((x) => x === v) ?? null;

/** ms an invitation stays open, also while the host is in another app sending it. */
export const INVITE = 15 * 60_000;
/** Said on the queue line when the host gives up, so that nobody waits for them. */
export const CALL_OFF = '{"k":"cancel"}';
const CODE = /^\d{4}$/;
const OURS = ['via', 'friend', 'daily', 'hl', 'web'] as const;

/** A challenge: what somebody made of one day's five kicks. Anyone can edit a link, so it is shown and never rewarded. */
export interface Dare { day: number; score: number }
const DARE = /^(0|[1-9]\d{0,5})-([0-5])$/;
export function readDare(v: string | null): Dare | null { const m = DARE.exec(v ?? ''); return m ? { day: Number(m[1]), score: Number(m[2]) } : null; }

export interface Arrival { via: Via | null; /** a friend is waiting under this code */ code: string | null; daily: boolean; dare: Dare | null; /** the address without what was read here, so that a reload does not repeat it */ rest: string }
export function readArrival(search: string): Arrival {
  const q = new URLSearchParams(search), code = q.get('friend') ?? '', dare = readDare(q.get('daily')), daily = q.has('daily') && !dare, via = viaOf(q.get('via'));
  for (const k of OURS) q.delete(k);
  const rest = q.toString();
  return { via, code: CODE.test(code) ? code : null, daily, dare, rest: rest && `?${rest}` };
}

/** The address of the game with a reason to come. `base` is where the game is served; empty = nowhere, as in an app without a server. */
export function playLink(base: string, via: Via, lang: string, code?: string | null, dare?: Dare): string {
  let url: URL; try { url = new URL('./', base); } catch { return ''; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  url.search = ''; url.searchParams.set('via', via);
  if (code) url.searchParams.set('friend', code); else if (dare) url.searchParams.set('daily', `${dare.day}-${dare.score}`); else if (via === 'daily') url.searchParams.set('daily', '1');
  // The preview in a chat is fetched by a machine that does not say which language the reader speaks.
  if (lang === 'ja') url.searchParams.set('hl', 'ja');
  return url.href;
}
export const withLink = (text: string, link: string): string => (link ? `${text}\n${link}` : text);
