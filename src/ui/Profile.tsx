import { useCallback, useEffect, useRef, useState } from 'react';
import { ClubError, SERVER, useClub } from '../app/club';
import { squarePhoto } from '../app/photo';
import { appleNative, appleWeb, cancelled, googleButton, googleNative, offered, platform, type Credential } from '../app/signin';
import { useGame } from '../app/store';
import { NAME_MAX } from '../core/account';
import { cardOf } from '../core/cards';
import { PROVIDERS, type AuthConfig, type Provider } from '../core/social';
import { cardText, table, type Key, type Lang } from '../i18n';
import { Avatar } from './Avatar';
import { useCtl, useT } from './hooks';
import { NetGate, Panel } from './Menus';

const BRAND: Record<Provider, string> = { apple: 'Apple', google: 'Google' };
/** Google knows Chinese by region, not by script. */
const googleLocale = (l: Lang): string => (l === 'zh-Hans' ? 'zh_CN' : l === 'zh-Hant' ? 'zh_TW' : l);
const why = (e: unknown, other: Key): Key => { const k = e instanceof ClubError ? `e_${e.why}` : ''; return k in table ? (k as Key) : other; };

function Name() {
  const t = useT(), ctl = useCtl(), current = useClub((s) => s.profile.name), [name, setName] = useState<string | null>(null), [said, setSaid] = useState<Key | null>(null);
  return (
    <section className="profile"><h3>{t('nameT')}</h3>
      <form onSubmit={(e) => { e.preventDefault(); if (name?.trim()) void ctl.club.rename(name).then(() => { setName(null); setSaid(null); }, (x) => setSaid(why(x, 'e_offline'))); }}><input maxLength={NAME_MAX} aria-label={t('nameT')} value={name ?? current} onChange={(e) => setName(e.target.value)} /><button className="line" disabled={!name?.trim() || name === current}><b>{t('save')}</b></button></form>
      {said && <p className="warn" role="alert">{t(said)}</p>}
    </section>
  );
}

function Picture() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), p = useClub((s) => s.profile), [busy, setBusy] = useState(false), [said, setSaid] = useState<Key | null>(null), file = useRef<HTMLInputElement>(null);
  const run = (work: Promise<void>) => { setBusy(true); setSaid(null); work.catch((e) => setSaid(why(e, 'photoBad'))).finally(() => setBusy(false)); };
  return (
    <section className="profile"><h3>{t('picture')}</h3>
      <div className="myface"><Avatar avatar={p.avatar} fallback={p.squad.takers[0]!} />
        <button className="line" disabled={busy} onClick={() => file.current?.click()}><b>{t(busy ? 'checking' : 'photoPick')}</b></button>
        <input ref={file} type="file" accept="image/*" aria-label={t('photoPick')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(squarePhoto(f).then((data) => ctl.club.uploadPhoto(data))); }} />
        {p.avatar && <button className="back" disabled={busy} onClick={() => run(ctl.club.setAvatar(''))}>{t('photoNone')}</button>}
      </div>
      {said && <p className="warn" role="alert">{t(said)}</p>}
      <p className="note">{t('photoRules')}</p><p className="note">{t('cardFaces')}</p>
      <div className="facepick">{Object.keys(p.owned).filter((id) => cardOf(id)).map((id) => <button key={id} disabled={busy} aria-pressed={p.avatar === `card:${id}`} aria-label={cardText(lang, cardOf(id)!.profile, 'name')} onClick={() => run(ctl.club.setAvatar(`card:${id}`))}><Avatar avatar={`card:${id}`} fallback={id} /></button>)}</div>
    </section>
  );
}

function SignIn() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), linked = useClub((s) => s.profile.linked), who = useClub((s) => s.profile.id);
  const [config, setConfig] = useState<AuthConfig | null>(null), [nonce, setNonce] = useState(''), [round, setRound] = useState(0), [pending, setPending] = useState<Credential | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState<Key | null>(null);
  const [apple, setApple] = useState<(() => Promise<Credential>) | null>(null), google = useRef<HTMLDivElement>(null), here = platform();
  const show = config ? offered(config) : { google: false, apple: false }, open = PROVIDERS.filter((p) => show[p] && !linked.includes(p)), wantGoogle = open.includes('google'), wantApple = open.includes('apple');

  // A fresh one-time word for every try.
  useEffect(() => { let on = true; void Promise.all([ctl.club.authConfig(), ctl.club.nonce()]).then(([c, n]) => { if (on) { setConfig(c); setNonce(n); } }, () => undefined); return () => { on = false; }; }, [ctl, round, who]);
  const attempt = useCallback((c: Credential, switching: boolean) => {
    setBusy(true); setSaid(null);
    ctl.club.signIn(c, switching).then(
      () => { setPending(null); setSaid('signedIn'); setRound((r) => r + 1); },
      (e) => { if (e instanceof ClubError && e.why === 'switch') setPending(c); else { setPending(null); setSaid(why(e, 'signInFail')); setRound((r) => r + 1); } },
    ).finally(() => setBusy(false));
  }, [ctl]);
  const failed = useCallback((e: unknown) => { if (!cancelled(e)) { console.warn('sign-in', e); setSaid('signInFail'); setRound((r) => r + 1); } }, []);
  useEffect(() => { if (here === 'web' && wantGoogle && nonce && google.current) void googleButton(google.current, config!.google, nonce, googleLocale(lang), (c) => attempt(c, false)).catch(failed); }, [here, wantGoogle, nonce, config, lang, attempt, failed]);
  useEffect(() => { if (here === 'web' && wantApple && nonce) void appleWeb(config!.apple, nonce, lang).then((f) => setApple(() => f), failed); }, [here, wantApple, nonce, config, lang, failed]);

  const tapApple = () => { const work = here === 'web' ? apple?.() : appleNative(nonce); void work?.then((c) => attempt(c, false), failed); };
  const tapGoogle = () => void googleNative(config!.google, nonce).then((c) => attempt(c, false), failed);
  if (!linked.length && !open.length) return null;
  return (
    <section className="profile"><h3>{t('loginT')}</h3>
      {linked.map((p) => <p key={p}>{t('linkedT', { p: BRAND[p] })}</p>)}
      {open.length > 0 && !linked.length && <p className="note">{t('loginD')}</p>}
      {pending ? <><p className="warn">{t('switchT')}</p><button className="line" disabled={busy} onClick={() => attempt(pending, true)}><b>{t('switchGo')}</b></button><button className="line" onClick={() => { setPending(null); setRound((r) => r + 1); }}><b>{t('cancel')}</b></button></> : (
        <div className="signins">
          {wantApple && <button className="apple" disabled={busy || !nonce || (here === 'web' && !apple)} onClick={tapApple}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.7c0-2.4 2-3.6 2.1-3.7-1.1-1.700-2.900-1.900-3.500-1.900-1.500-.2-2.900.9-3.700.9-.8 0-1.900-.9-3.200-.8-1.600 0-3.200 1-4 2.400-1.700 3-.4 7.400 1.2 9.800.8 1.200 1.800 2.500 3.100 2.500 1.200-.1 1.700-.8 3.200-.8s1.900.8 3.200.8 2.200-1.2 3-2.400c.9-1.400 1.3-2.700 1.3-2.800-.1 0-2.700-1-2.700-4zM14 5.500c.7-.8 1.100-2 1-3.100-1 0-2.200.7-2.900 1.500-.6.700-1.200 1.900-1 3 1.100.1 2.200-.6 2.9-1.400z" /></svg>{t('withApple')}</button>}
          {wantGoogle && (here === 'web' ? <div className="gbutton" ref={google} /> : <button className="apple" disabled={busy || !nonce} onClick={tapGoogle}>{t('withGoogle')}</button>)}
        </div>
      )}
      {said && <p className={said === 'signedIn' ? 'note' : 'warn'} role="status">{t(said)}</p>}
      {linked.length > 0 && <><p className="note">{t('logoutD')}</p><button className="line" disabled={busy} onClick={() => { setBusy(true); ctl.club.signOut().then(() => setSaid(null), (e) => setSaid(why(e, 'e_offline'))).finally(() => setBusy(false)); }}><b>{t('logout')}</b></button></>}
    </section>
  );
}

/** The key that moves the account to another device without any sign-in. */
function Move() {
  const t = useT(), ctl = useCtl(), [shown, setShown] = useState(false), [key, setKey] = useState(''), [said, setSaid] = useState<Key | null>(null);
  return (
    <section className="profile account"><h3>{t('moveT')}</h3><p className="note">{t('moveD')}</p>
      {shown ? <div className="key"><code>{ctl.club.token}</code><button className="line" onClick={() => void navigator.clipboard.writeText(ctl.club.token ?? '').then(() => setSaid('copied'), () => undefined)}><b>{t('copy')}</b></button></div> : <button className="line" onClick={() => setShown(true)}><b>{t('showKey')}</b></button>}
      <form onSubmit={(e) => { e.preventDefault(); void ctl.club.adopt(key).then((ok) => { setSaid(ok ? 'adopted' : 'adoptFail'); if (ok) { setKey(''); setShown(false); } }); }}><input autoComplete="off" spellCheck={false} aria-label={t('enterKey')} placeholder={t('enterKey')} value={key} onChange={(e) => setKey(e.target.value)} /><button className="line" disabled={key.trim().length < 60}><b>{t('adopt')}</b></button></form>
      {key && <p className="warn">{t('adoptWarn')}</p>}{said && <p role="status">{t(said)}</p>}
    </section>
  );
}

function Care() {
  const t = useT(), ctl = useCtl(), [sure, setSure] = useState(false), [said, setSaid] = useState<Key | null>(null);
  return (
    <section className="profile">
      <p className="legal"><a href={`${SERVER}/privacy.html`} target="_blank" rel="noreferrer">{t('privacy')}</a></p>
      {sure ? <><p className="warn">{t('deleteD')}</p><button className="line" onClick={() => { setSure(false); void ctl.club.deleteAccount().catch(() => setSaid('e_offline')); }}><b>{t('deleteGo')}</b></button><button className="line" onClick={() => setSure(false)}><b>{t('cancel')}</b></button></> : <button className="back" onClick={() => setSure(true)}>{t('deleteT')}</button>}
      {said && <p className="warn" role="alert">{t(said)}</p>}
    </section>
  );
}

/** When only the card catalog is outdated, keep account removal and
 * sign-out available without asking for an unsupported profile or squad. */
function OldAccountControls(){
  const t=useT(),ctl=useCtl(),linked=useClub(s=>s.profile.linked),[busy,setBusy]=useState(false),[said,setSaid]=useState<Key|null>(null);
  return <>{linked.length>0&&<section className="profile">
    <p className="note">{t('logoutD')}</p><button className="line" disabled={busy} onClick={()=>{setBusy(true);setSaid(null);ctl.club.signOut().catch(e=>setSaid(why(e,'e_offline'))).finally(()=>setBusy(false));}}><b>{t('logout')}</b></button>
    {said&&<p className="warn" role="alert">{t(said)}</p>}
  </section>}<Care/></>;
}
export function ProfileScreen() {
  const t=useT(),ctl=useCtl(),who=useClub(s=>s.profile.id),net=useClub(s=>s.net);
  if(net==='old'&&ctl.club.token)return <Panel title={t('profileT')}><NetGate>{null}</NetGate><OldAccountControls key={who}/></Panel>;
  return <Panel title={t('profileT')}><NetGate><Name key={`n${who}`} /><Picture key={`p${who}`} /><SignIn /><Move key={`m${who}`} /><Care key={`c${who}`} /></NetGate></Panel>;
}
