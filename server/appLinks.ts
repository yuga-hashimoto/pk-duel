/** The two files phones read to learn that the app may open our links. */
export interface AppIds { APPLE_TEAM_ID?: string; APPLE_BUNDLE_ID?: string; /** SHA-256 fingerprints of the keys the Android app is signed with, comma separated */ ANDROID_CERTS?: string }
const CERT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });
const none = () => new Response('Not found', { status: 404 });

export function wellKnown(path: string, env: AppIds): Response | null {
  if (path === '/.well-known/apple-app-site-association') {
    if (!env.APPLE_TEAM_ID || !env.APPLE_BUNDLE_ID) return none();
    // Only the start page with a reason to come: the plain game, the terms and the privacy page stay in the browser.
    return json({ applinks: { details: [{ appIDs: [`${env.APPLE_TEAM_ID}.${env.APPLE_BUNDLE_ID}`], components: [{ '/': '/', '?': { via: '?*' } }] }] } });
  }
  if (path === '/.well-known/assetlinks.json') {
    const certs = (env.ANDROID_CERTS ?? '').split(',').map((c) => c.trim().toUpperCase()).filter((c) => CERT.test(c));
    if (!certs.length) return none();
    return json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'app.pkduel.game', sha256_cert_fingerprints: certs } }]);
  }
  return null;
}
