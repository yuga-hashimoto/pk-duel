import { describe, expect, it } from 'vitest';
import { wellKnown } from './appLinks';
import { guideBody, storeFor, webLink } from './guide';

const CERT = '80:79:F4:50:F0:8A:19:69:61:1D:4C:82:B7:63:B4:04:AA:E1:E2:A7:69:05:1E:04:1F:2B:F3:ED:D7:85:4C:09';
const at = (q: string) => new URL(`https://game.example/${q}`);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const OUT = { APP_STORE_ID: '123456789', PLAY_STORE: '1' };

describe('proof files', () => {
  it('names the app for links with via only, and is missing without a team', async () => {
    const res = wellKnown('/.well-known/apple-app-site-association', { APPLE_TEAM_ID: 'TEAM', APPLE_BUNDLE_ID: 'app.pkduel.game' })!;
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(await res.json()).toEqual({ applinks: { details: [{ appIDs: ['TEAM.app.pkduel.game'], components: [{ '/': '/', '?': { via: '?*' } }] }] } });
    expect(wellKnown('/.well-known/apple-app-site-association', { APPLE_BUNDLE_ID: 'app.pkduel.game' })!.status).toBe(404);
  });
  it('lists only well formed fingerprints', async () => {
    const res = wellKnown('/.well-known/assetlinks.json', { ANDROID_CERTS: ` ${CERT.toLowerCase()} ,nonsense,AA:BB` })!;
    const [entry] = (await res.json()) as { target: { package_name: string; sha256_cert_fingerprints: string[] } }[];
    expect(entry!.target).toMatchObject({ package_name: 'app.pkduel.game', sha256_cert_fingerprints: [CERT] });
    for (const ANDROID_CERTS of ['', 'nonsense', undefined]) expect(wellKnown('/.well-known/assetlinks.json', { ANDROID_CERTS })!.status).toBe(404);
    expect(wellKnown('/.well-known/other', {})).toBeNull();
  });
});

describe('the way to the store', () => {
  it('sends each phone to its own store with nothing but the kind of link', () => {
    expect(storeFor(at('?via=invite&friend=1234'), IPHONE, OUT)).toBe('https://apps.apple.com/app/id123456789?ct=invite&mt=8');
    expect(storeFor(at('?via=dare&daily=1-3'), ANDROID, OUT)).toBe('https://play.google.com/store/apps/details?id=app.pkduel.game&referrer=utm_source%3Dlink%26utm_campaign%3Ddare');
  });
  it('plays in the browser otherwise', () => {
    const url = at('?via=share');
    for (const env of [{}, { APP_STORE_ID: '', PLAY_STORE: '' }, { APP_STORE_ID: '12"345678', PLAY_STORE: 'yes' }]) for (const ua of [IPHONE, ANDROID]) expect(storeFor(url, ua, env)).toBeNull();
    for (const ua of [MAC, null]) expect(storeFor(url, ua, OUT)).toBeNull();
    for (const q of ['', '?via=nobody', '?friend=1234', '?via=share&web=1', 'about?via=share']) expect(storeFor(at(q), IPHONE, OUT)).toBeNull();
  });
  it('gives robots the normal page, also those dressed as phones, but not people', () => {
    for (const bot of ['Twitterbot/1.0', 'facebookexternalhit/1.1', 'Slackbot-LinkExpanding 1.0', 'Discordbot/2.0', 'facebookexternalhit/1.1;line-poker/1.0', `${ANDROID} (compatible; Googlebot/2.1)`, `${IPHONE} (compatible; bingbot/2.0)`, 'Google-InspectionTool/1.0 Android', 'WhatsApp/2.23 Android'])
      expect(storeFor(at('?via=share'), bot, OUT), bot).toBeNull();
    for (const person of [`${IPHONE} Line/14.1.0`, ANDROID.replace('Pixel 7', 'CUBOT X30')]) expect(storeFor(at('?via=share'), person, OUT), person).not.toBeNull();
  });
  it('rebuilds the browser link from checked values', () => {
    expect(webLink(at('?via=invite&friend=1234&hl=ja&evil=%22%3E%3Cscript%3E'))).toBe('/?via=invite&friend=1234&hl=ja&web=1');
    expect(webLink(at('?via=dare&daily=20000-3'))).toBe('/?via=dare&daily=20000-3&web=1');
    expect(webLink(at('?via=daily&daily=%3Cx&hl=%22'))).toBe('/?via=daily&daily=1&web=1');
    expect(webLink(at('?via=share&friend=12"4'))).toBe('/?via=share&web=1');
  });
  it('says what came, and carries no text of the address', () => {
    const html = guideBody(at('?via=invite&friend=1234&evil=<script>'), 'https://apps.apple.com/app/id123456789?ct=invite&mt=8', true);
    expect(html).toContain('招待'); expect(html).toContain('href="https://apps.apple.com/app/id123456789?ct=invite&amp;mt=8"'); expect(html).not.toMatch(/evil|script|1234"/);
    expect(guideBody(at('?via=dare&daily=1-3'), 'https://play.google.com/', false)).toContain('they got 3/5');
  });
});
