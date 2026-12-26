import { Capacitor } from '@capacitor/core';
import type { AuthConfig, Provider } from '../core/social';

/** Gets an ID token from Google or Apple: their own scripts in the browser, their own sheets in the apps. */
export interface Credential { provider: Provider; idToken: string; nonce: string; /** Apple: for taking the sign-in back later */ code?: string; web?: boolean }

export const platform = (): 'web' | 'android' | 'ios' => Capacitor.getPlatform() as 'web' | 'android' | 'ios';
/** Which buttons can work here. Apple is offered in the browser and on iOS only. */
export const offered = (c: AuthConfig, on = platform()): Record<Provider, boolean> => ({ google: !!c.google && (on !== 'ios' || !!c.googleIos), apple: !!c.apple && on !== 'android' });
/** True when the player just closed the sheet: nothing to say about that. */
export const cancelled = (e: unknown): boolean => /cancel|popup_closed|user_closed/i.test(`${(e as { code?: unknown })?.code} ${(e as { error?: unknown })?.error} ${(e as Error)?.message}`);

const scripts = new Map<string, Promise<void>>();
function script(src: string): Promise<void> {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => { scripts.delete(src); s.remove(); no(new Error(`could not load ${src}`)); }; document.head.append(s); });
    scripts.set(src, p);
  }
  return p;
}

interface GoogleId { initialize(o: object): void; renderButton(el: HTMLElement, o: object): void }
interface AppleId { auth: { init(o: object): void; signIn(): Promise<{ authorization: { id_token: string; code: string } }> } }
declare global { interface Window { google?: { accounts: { id: GoogleId } }; AppleID?: AppleId } }

/** Google only signs in through a button that it draws itself. */
export async function googleButton(el: HTMLElement, client: string, nonce: string, lang: string, done: (c: Credential) => void): Promise<void> {
  await script('https://accounts.google.com/gsi/client');
  const id = window.google!.accounts.id;
  id.initialize({ client_id: client, nonce, callback: (r: { credential: string }) => done({ provider: 'google', idToken: r.credential, nonce, web: true }) });
  el.replaceChildren(); id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: 280, locale: lang });
}
/** Loaded ahead, so that the tap on the button opens the window at once. */
export async function appleWeb(client: string, nonce: string, lang: string): Promise<() => Promise<Credential>> {
  await script(`https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/${lang === 'ja' ? 'ja_JP' : 'en_US'}/appleid.auth.js`);
  window.AppleID!.auth.init({ clientId: client, scope: '', redirectURI: `${location.origin}/`, nonce, usePopup: true });
  return async () => { const { authorization: a } = await window.AppleID!.auth.signIn(); return { provider: 'apple', idToken: a.id_token, code: a.code, nonce, web: true }; };
}

export async function googleNative(client: string, nonce: string): Promise<Credential> {
  const { GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
  await GoogleSignIn.initialize({ clientId: client });
  const { idToken } = await GoogleSignIn.signIn({ nonce });
  return { provider: 'google', idToken, nonce };
}
export async function appleNative(nonce: string): Promise<Credential> {
  const { AppleSignIn } = await import('@capawesome/capacitor-apple-sign-in');
  const r = await AppleSignIn.signIn({ nonce });
  return { provider: 'apple', idToken: r.idToken, code: r.authorizationCode, nonce };
}
