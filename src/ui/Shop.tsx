import { useEffect, useRef, useState } from 'react';
import { ClubError, useClub } from '../app/club';
import { useGame } from '../app/store';
import type { ApiError } from '../core/account';
import type { Card } from '../core/cards';
import { dayEnd, dayOf, featuredOf, ODDS, PIGGY, PITY, PRICE, REFILL, shelfOf, weekOf, type Drawn } from '../core/economy';
import { cardText, type Key } from '../i18n';
import { CardFace, Stars } from './Card';
import { GemShop, PayPick, useGemsToo, Videos } from './Store';
import type { Pay } from '../core/shop';
import { useCtl, useServerNow, useT } from './hooks';
import { NetGate, Panel, Purse } from './Menus';
import { Opening } from './Scout';
import { CardDetail } from './Team';

/** crypto.randomUUID only exists on https pages. */
const wish = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const clock = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60_000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/** What fills up by itself: free coins with time, the piggy bank with every match. On the home screen and in the shop. */
export function Fillers({ onCard }: { onCard: (d: Drawn) => void }) {
  const t = useT(), ctl = useCtl(), p = useClub((s) => s.profile), now = useServerNow(), [busy, setBusy] = useState(false), free = p.refillAt <= now, full = p.piggy >= PIGGY.matches;
  const smash = async () => { if (busy) return; setBusy(true); try { const r = await ctl.club.piggy(); ctl.sound('cheer'); onCard(r.card); } catch { /* the page says that there is no connection */ } finally { setBusy(false); } };
  return (
    <section className="fillers">
      <button data-ready={free} disabled={!free} onClick={() => { ctl.sound('confirm'); void ctl.club.refill(); }}><b>{t('refillT')}</b><span className="coin">+{REFILL.coins}</span><small>{free ? t('take') : t('inTime', { t: clock(p.refillAt - now) })}</small></button>
      <button data-ready={full} disabled={!full || busy} onClick={() => void smash()}><b>{t('piggyT')}</b><span className="coin">{(p.piggy * PIGGY.coins).toLocaleString()}<small>/ {PIGGY.matches * PIGGY.coins}</small></span>{full ? <small>{t('piggyOpen', { s: PIGGY.stars })}</small> : <i><u style={{ width: `${(p.piggy / PIGGY.matches) * 100}%` }} /></i>}</button>
    </section>
  );
}

/** What coins and gems buy, the videos of the day, and the gem packs where the app can sell them. */
export function Shop() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), p = useClub((s) => s.profile), now = useServerNow(), [cards, setCards] = useState<readonly Drawn[] | null>(null), [busy, setBusy] = useState(false), [why, setWhy] = useState<ApiError | null>(null), [odds, setOdds] = useState(false), [pay, setPay] = useState<Pay>('coins'), gemsToo = useGemsToo();
  const star = featuredOf(weekOf(now)), key = useRef<string | null>(null), shelf = shelfOf(dayOf(now));
  const online=useClub(s=>s.net==='online'),[returning]=useState(()=>useGame.getState().shopReturn);
  const [look,setLook]=useState<Card|null>(()=>online?(returning===star.id?star:shelf.find(item=>item.card.id===returning)?.card??null):null);
  // Reopen only a still-listed card. Prices and purchase eligibility are read
  // anew after practice; a shop rotation must not resurrect an expired offer.
  useEffect(()=>{if(returning&&useGame.getState().shopReturn===returning)useGame.getState().set({shopReturn:null});},[returning]);
  const attempt = async (f: () => Promise<readonly Drawn[]>): Promise<ApiError | null> => { setBusy(true); setWhy(null); try { setCards(await f()); setLook(null); return null; } catch (e) { const w = e instanceof ClubError ? e.why : 'busy'; setWhy(w); return w; } finally { setBusy(false); } };
  const draw = async (n: 1 | 10) => { if (busy) return; key.current ??= wish(); /* a repeated try after a lost answer is the same wish */ if ((await attempt(async () => (await ctl.club.draw(n, key.current!, pay)).cards)) !== 'offline') key.current = null; };
  const purse = p[pay];
  if (cards) return <Opening cards={cards} onDone={() => setCards(null)} />;
  if (look) {
    const item = shelf.find((x) => x.card === look), offer = item && !p.bought.includes(look.id) ? { price: item.price, busy:busy||!online, why, onBuy: (with_: Pay) => void attempt(async () => [(await ctl.club.buy(look.id, with_)).card]) } : undefined;
    return <CardDetail card={look} offer={offer} trialFirst onTrial={!busy?()=>ctl.startCardTrial(look.id,undefined,'shop'):undefined} onClose={() => { setLook(null); setWhy(null); }} />;
  }
  const scout = (
    <section className={`draws star r${star.rarity}`} key="scout">
      <h3>{t('scout')}</h3>
      <button className="face" onClick={() => setLook(star)} aria-label={t('details')}><CardFace card={star} /></button>
      <div><h4>{t('featured')}</h4><h2>{cardText(lang, star.profile, 'name')}</h2></div>
      {gemsToo && <PayPick value={pay} onPick={setPay} />}
      <button className="big" data-primary disabled={busy || (!p.tickets && purse < PRICE.ten)} onClick={() => void draw(10)}><b>{busy ? t('opening') : t(p.tickets ? 'drawFree' : 'draw10')}</b>{!p.tickets && <span className={pay === 'gems' ? 'gem' : 'coin'}>{PRICE.ten.toLocaleString()}</span>}</button>
      <button className="line" disabled={busy || (!p.singles && purse < PRICE.one)} onClick={() => void draw(1)}><b>{t(p.singles ? 'draw1Free' : 'draw1')}</b>{p.singles ? <span>{t('freeN', { n: p.singles })}</span> : <span className={pay === 'gems' ? 'gem' : 'coin'}>{PRICE.one.toLocaleString()}</span>}</button>
      <p className="note">{t('pityN', { n: PITY - p.pity })}</p>
      {why && <p className="warn" role="alert">{t(why === 'coins' && pay === 'gems' ? 'poorGems' : (`e_${why}` as Key))}</p>}
      <div className="wide"><button className="more" aria-expanded={odds} onClick={() => setOdds(!odds)}>{t('oddsT')}</button>{odds && <><ul className="bars odds">{([5, 4, 3, 2, 1] as const).map((r) => <li key={r}><span><Stars n={r} /></span><i><u style={{ width: `${ODDS[r] * 2}%` }} /></i><b>{ODDS[r]}%</b></li>)}</ul><p className="note">{t('ten3')} {t('oddsNote', { p: ODDS[5] })}</p></>}</div>
    </section>
  );
  const today = (
    <section className="shelf" key="today"><h3>{t('shelfT')}<small>{t('shelfNew', { t: clock(dayEnd(now) - now) })}</small></h3>
      <div>{shelf.map(({ card, price }) => { const sold = p.bought.includes(card.id); return <button key={card.id} data-sold={sold} onClick={() => setLook(card)}><CardFace card={card} level={p.owned[card.id] ?? 1} /><span className={sold ? '' : 'coin'}>{sold ? t('sold') : price.toLocaleString()}</span></button>; })}</div>
    </section>
  );
  return (
    <Panel wide docked title={t('shop')} aside={<Purse />}>
      <NetGate>
        <Fillers onCard={(d) => setCards([d])} />
        {/* The draw that a video wins is the free one: it is used at once. */}
        <Videos onDraw={() => void draw(1)} />
        {p.tickets > 0 || p.singles > 0 ? [scout, today] : [today, scout]}
        <GemShop />
      </NetGate>
    </Panel>
  );
}
