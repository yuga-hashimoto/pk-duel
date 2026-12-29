import { useEffect, useState } from 'react';
import { SERVER, useClub } from '../app/club';
import { useMoney } from '../app/money';
import { AD, overLimit, PASS_PRODUCT, productOf, PRODUCTS, type AdKind, type Age, type Pay, type ProductId } from '../core/shop';
import type { Key } from '../i18n';
import { useCtl, useT } from './hooks';

/** Coins or gems: offered only to whoever has gems or could buy some. */
export function useGemsToo(): boolean { const gems = useClub((s) => s.profile.gems), shop = useMoney((s) => s.money.shop); return gems > 0 || shop; }
export function PayPick({ value, onPick }: { value: Pay; onPick: (v: Pay) => void }) {
  const t = useT();
  return <div className="pay" role="group" aria-label={t('payWith')}>{(['coins', 'gems'] as const).map((v) => <button key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{t(v)}</button>)}</div>;
}

/** Shows a video and waits until the server has booked it. */
export function useVideo() {
  const ctl = useCtl(), [busy, setBusy] = useState(false), [said, setSaid] = useState<Key | null>(null);
  const watch = async (kind: AdKind): Promise<boolean> => {
    if (busy) return false; setBusy(true); setSaid(null);
    try {
      const p = useClub.getState().profile;
      if (!(await ctl.quietly(() => useMoney.getState().money.watch(kind, p.id)))) { setSaid('videoNone'); return false; }
      const booked = await ctl.club.awaitAd(kind, p.adsLeft[kind]); setSaid(booked ? null : 'videoLate'); return booked;
    } finally { setBusy(false); }
  };
  return { watch, busy, said };
}

/** The two videos of the day. Nothing plays unless one of these is pressed. `onDraw`: a free draw was just won. */
export function Videos({ onDraw }: { onDraw: () => void }) {
  const t = useT(), ctl = useCtl(), ads = useMoney((s) => s.money.ads), left = useClub((s) => s.profile.adsLeft), { watch, busy, said } = useVideo();
  if (!ads) return null;
  return (
    <section className="videos"><h3>{t('videoT')}</h3>
      <div>
        <button className="line" disabled={busy || !left.coins} onClick={() => void watch('coins').then((ok) => ok && ctl.sound('cheer'))}><b>{t('videoCoins', { n: AD.coins.value })}</b><span>{t('videoLeft', { n: left.coins })}</span></button>
        <button className="line" disabled={busy || !left.draw} onClick={() => void watch('draw').then((ok) => { if (ok) onDraw(); })}><b>{t('videoDraw')}</b><span>{t('videoLeft', { n: left.draw })}</span></button>
      </div>
      {said && <p className="note" role="status">{t(said)}</p>}
    </section>
  );
}

/** After a match: coins for the next one, for whoever wants to watch. Not there without videos, or once today's are used up. */
export function CoinVideo() {
  const t = useT(), ctl = useCtl(), ads = useMoney((s) => s.money.ads), left = useClub((s) => s.profile.adsLeft.coins), { watch, busy, said } = useVideo();
  if (!ads || (!left && !said)) return null;
  return <div className="res-video">{left > 0 && <button className="line" disabled={busy} onClick={() => void watch('coins').then((ok) => ok && ctl.sound('cheer'))}><b>{t('videoCoins', { n: AD.coins.value })}</b><span>{t('videoLeft', { n: left })}</span></button>}{said && <p className="note" role="status">{t(said)}</p>}</div>;
}

/** The stores' price tags; until they arrive, the yen they were set at. */
function usePrices(): (id: ProductId) => string {
  const money = useMoney((s) => s.money), account = useClub((s) => s.profile.id), [tags, setTags] = useState<Partial<Record<ProductId, string>>>({});
  useEffect(() => { let on = true; if (money.shop && account) void money.prices(account).then((x) => { if (on) setTags(x); }); return () => { on = false; }; }, [money, account]);
  return (id) => tags[id] ?? `¥${productOf(id)!.yen.toLocaleString('ja-JP')}`;
}

function useBuy() {
  const ctl = useCtl(), [busy, setBusy] = useState(false), [said, setSaid] = useState<Key | null>(null), [asking, setAsking] = useState<ProductId | null>(null);
  const buy = async (id: ProductId) => {
    const p = useClub.getState().profile; if (busy) return; setSaid(null);
    if (!p.age) { setAsking(id); return; }
    if (overLimit(p.age, p.spent, productOf(id)!.yen)) { setSaid('overLimit'); return; }
    setBusy(true);
    try {
      const r = await ctl.quietly(() => useMoney.getState().money.buy(id, p.id));
      if (r !== 'bought') { if (r === 'failed') setSaid('buyFail'); return; }
      // The store's word can take a moment to reach the server.
      const spent = p.spent; let there = false;
      for (let i = 0; i < 4 && !there; i++) { if (i) await new Promise((x) => setTimeout(x, 1500)); there = (await ctl.club.sync()) && useClub.getState().profile.spent > spent; }
      if (there) ctl.sound('cheer'); setSaid(there ? 'bought' : 'buyLate');
    } finally { setBusy(false); }
  };
  const answer = async (band: Age) => { const id = asking; setAsking(null); if (id && (await ctl.club.setAge(band))) await buy(id); };
  return { buy, busy, said, asking, answer, cancel: () => setAsking(null) };
}

/** Asked once, before the first purchase. */
function AgeGate({ onPick, onCancel }: { onPick: (a: Age) => void; onCancel: () => void }) {
  const t = useT();
  return (
    <div className="age" role="dialog" aria-label={t('ageT')}><h4>{t('ageT')}</h4><p className="note">{t('ageD')}</p>
      {(['u16', 'u18', 'adult'] as const).map((a) => <button key={a} className="line" onClick={() => onPick(a)}><b>{t(`age_${a}`)}</b></button>)}
      <button className="more" onClick={onCancel}>{t('cancel')}</button>
    </div>
  );
}

const site = (path: string): string => (SERVER ? `${SERVER.replace(/\/$/, '')}/` : './') + path;
/** The privacy policy is one page for the whole game; the other two are about what is sold. */
const page = (name: 'terms' | 'privacy' | 'commerce'): string => site(name === 'privacy' ? 'privacy.html' : `legal/${name}.html`);
export function LegalLinks() {
  const t = useT();
  return <p className="legal">{(['terms', 'privacy', 'commerce'] as const).map((n) => <a key={n} href={page(n)} target="_blank" rel="noreferrer">{t(`legal_${n}`)}</a>)}</p>;
}

export function GemShop() {
  const t = useT(), shop = useMoney((s) => s.money.shop), price = usePrices(), { buy, busy, said, asking, answer, cancel } = useBuy();
  if (!shop) return null;
  return (
    <section className="gemshop"><h3>{t('gemShopT')}</h3><p className="note">{t('gemD')}</p>
      <div>{PRODUCTS.filter((p) => p.gems).map((p) => <button key={p.id} disabled={busy} onClick={() => void buy(p.id)}><span className="gem">{p.gems.toLocaleString()}</span><b>{price(p.id)}</b></button>)}</div>
      {asking && <AgeGate onPick={(a) => void answer(a)} onCancel={cancel} />}
      {said && <p className="note" role="status">{t(said)}</p>}
      <LegalLinks />
    </section>
  );
}

/** On the season's road: the second track, for this month. */
export function PassOffer() {
  const t = useT(), shop = useMoney((s) => s.money.shop), has = useClub((s) => s.profile.pass), price = usePrices(), { buy, busy, said, asking, answer, cancel } = useBuy();
  if (has) return <p className="note">{t('passHave')}</p>;
  if (!shop) return null;
  return (
    <section className="passoffer">
      <button className="big gold" disabled={busy} onClick={() => void buy(PASS_PRODUCT)}><b>{t('passUnlock')}</b><span>{price(PASS_PRODUCT)}</span></button>
      <p className="note">{t('passD')}</p>
      {asking && <AgeGate onPick={(a) => void answer(a)} onCancel={cancel} />}
      {said && <p className="note" role="status">{t(said)}</p>}
      <LegalLinks />
    </section>
  );
}
