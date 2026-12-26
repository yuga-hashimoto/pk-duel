import { useEffect, useState } from 'react';
import { ClubError, useClub } from '../app/club';
import { useGame } from '../app/store';
import type { ApiError } from '../core/account';
import { cardOf, CARDS, figuresOf, MAX_FIGURE, MAX_LEVEL, PER_LEVEL, squadStrength, strengthOf, type Card, type Squad } from '../core/cards';
import { collected, trainPrice } from '../core/economy';
import { CardFace, figureKeys, Stars } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';
import { kickKey, runKey } from './Kicks';
import { trainable } from './Dock';
import { useGemsToo } from './Store';
import type { Pay } from '../core/shop';
import { Choice, Panel, Purse } from './Menus';
import type { Key } from '../i18n';
import type { RunUp } from '../core/types';

/** A place in the team: -1 is the goal, 0 to 4 the order of the kicks. */
type Slot = number;
export const slotCard = (s: Squad, i: Slot): string => (i < 0 ? s.keeper : s.takers[i]!);
/** Puts a card in a place; a taker who is already in the team changes places. */
export function place(s: Squad, i: Slot, id: string): Squad {
  if (i < 0) return { ...s, keeper: id };
  const from = s.takers.indexOf(id), out = s.takers[i]!;
  return { ...s, takers: s.takers.map((x, j) => (j === i ? id : j === from ? out : x)) };
}

export function SquadRow({ squad, owned, slot, onPick }: { squad: Squad; owned: Readonly<Record<string, number>>; slot?: Slot | null; onPick?: (i: Slot) => void }) {
  const t = useT(), p = useClub((s) => s.profile);
  return <div className="squad">{[-1, 0, 1, 2, 3, 4].map((i) => { const c = cardOf(slotCard(squad, i))!, face = <><CardFace card={c} level={owned[c.id] ?? 1} size="mini" /><small>{i < 0 ? t('keepers') : t('kicksNth', { n: i + 1 })}</small></>; return onPick ? <button key={i} aria-pressed={slot === i} data-up={trainable(p, c.id) ? '' : undefined} onClick={() => onPick(i)}>{face}</button> : <div key={i}>{face}</div>; })}</div>;
}

/** A sure level for coins. The figures behind it grow at once. */
function Training({ card, level, main }: { card: Card; level: number; main: boolean }) {
  const t = useT(), ctl = useCtl(), coins = useClub((s) => s.profile.coins), gems = useClub((s) => s.profile.gems), gemsToo = useGemsToo(), online = useClub((s) => s.net === 'online'), [busy, setBusy] = useState(false), [why, setWhy] = useState<ApiError | null>(null), price = trainPrice(card, level); if (price === null || !online) return null;
  const train = async (pay: Pay = 'coins') => { if (busy) return; setBusy(true); setWhy(null); try { await ctl.club.train(card.id, pay); ctl.sound(level + 1 >= MAX_LEVEL ? 'cheer' : 'confirm'); } catch (e) { setWhy(e instanceof ClubError ? e.why : 'busy'); } finally { setBusy(false); } };
  return <div className="training"><button className={main ? 'big' : 'line'} data-primary={main ? '' : undefined} disabled={busy || coins < price} onClick={() => void train()}><b>{t('trainTo', { n: level + 1 })}</b><span><em className="coin">{price.toLocaleString()}</em> {t('trainD', { n: PER_LEVEL })}</span></button>{gemsToo && <button className="line" disabled={busy || gems < price} onClick={() => void train('gems')}><b>{t('trainGems')}</b><em className="gem">{price.toLocaleString()}</em></button>}{why ? <p className="warn" role="alert">{t(`e_${why}` as Key)}</p> : coins < price && <p className="note">{t('shortN', { n: (price - coins).toLocaleString() })}</p>}</div>;
}

export interface Offer { price: number; busy: boolean; why: ApiError | null; onBuy: (pay: Pay) => void }
/** One card large, its story, and what each figure does. The character stands on the pitch behind it. `offer`: it is for sale right now. */
export function CardDetail({ card, onClose, onUse, using, offer }: { card: Card; onClose: () => void; onUse?: (() => void) | undefined; using?: boolean | undefined; offer?: Offer | undefined }) {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), level = useClub((s) => s.profile.owned[card.id]), coins = useClub((s) => s.profile.coins), gems = useClub((s) => s.profile.gems), gemsToo = useGemsToo(), p = card.profile, f = figuresOf(card, level ?? 1); useMenuNav(true, onClose);
  useEffect(() => { ctl.showcase(card.id); return () => ctl.showcase(null); }, [ctl, card.id]);
  const run = card.kind === 'taker' ? (Object.entries(card.profile.runUps) as [RunUp, number][]).sort((a, b) => b[1] - a[1])[0]![0] : null;
  return (
    <main className={`detail r${card.rarity}`} data-menu>
      <button className="back" onClick={onClose}>{t('back')}</button><span className="purse"><Purse /></span>
      <section>
        <h2>{p.name[lang]}</h2><p className="tag"><Stars n={card.rarity} /> {p.tag[lang]}</p><p>{p.note[lang]}</p>
        {level ? <p className="lvl" key={level}><b>{t('levelN', { n: level })}</b>{Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} data-on={i < level} />)}<strong>{strengthOf(card, level)}</strong></p> : <p className="lvl">{t('notOwned')}</p>}
        {offer && <div className="training"><button className="big" data-primary disabled={offer.busy || coins < offer.price} onClick={() => offer.onBuy('coins')}><b>{t(level ? 'buyLevel' : 'buy')}</b><span><em className="coin">{offer.price.toLocaleString()}</em></span></button>{gemsToo && <button className="line" disabled={offer.busy || gems < offer.price} onClick={() => offer.onBuy('gems')}><b>{t('buyGems')}</b><em className="gem">{offer.price.toLocaleString()}</em></button>}{offer.why ? <p className="warn" role="alert">{t(`e_${offer.why}` as Key)}</p> : coins < offer.price && <p className="note">{t('shortN', { n: (offer.price - coins).toLocaleString() })}</p>}</div>}
        {level && !offer ? <Training card={card} level={level} main={!onUse || !!using} /> : null}
        {onUse && (using ? <p className="note">{t('inTeam')}</p> : <button className="big" data-primary onClick={onUse}><b>{t('putIn')}</b></button>)}
        <ul className="figures">{figureKeys(card).map((k, i) => <li key={k}><b>{t(k)}</b><i><u style={{ width: `${(f[i]! / MAX_FIGURE) * 100}%` }} /></i><strong>{f[i]}</strong><small>{t(k.replace('f_', 'fx_') as Key)}</small></li>)}</ul>
        {card.kind === 'taker' && <p className="note"><b>{t('signatureT')}: {t(kickKey(card.signature))}</b> {t('signatureD')} / {t('runUpT')}: {t(runKey(run!))}</p>}
      </section>
    </main>
  );
}

function Cosmetics() {
  const ctl = useCtl(), ja = useGame(s=>s.lang==='ja'), s = useGame(s=>s.settings);
  if (!s.cup.best) return <p className="note">{ja?'PKカップ初戦勝利で外観を解放':'Win the first cup match to unlock cosmetics'}</p>;
  return <section><h3>{ja?'外観（能力に影響なし）':'Appearance (visual only)'}</h3>
    <div className="cosmetic-preview"><i style={{background:s.ballStyle==='ocean'?'#00c9f5':s.ballStyle==='sunset'?'#ff8224':'#0d52bf'}}/><i style={{background:s.kitStyle==='ice'?'#e1edf8':s.kitStyle==='ember'?'#e77725':'#53657b'}}/></div>
    <Choice label={ja?'ボール':'Ball'} value={s.ballStyle} options={ [['classic','Classic'],['ocean','Ocean'],['sunset','Sunset']] } onPick={ballStyle=>ctl.saveSettings({ballStyle})}/>
    <Choice label={ja?'チームカラー':'Kit'} value={s.kitStyle} options={ [['original','Original'],['ice','Ice'],['ember','Ember']] } onPick={kitStyle=>ctl.saveSettings({kitStyle})}/>
    <button className="line" onClick={()=>ctl.saveSettings({ballStyle:'classic',kitStyle:'original'})}>{ja?'初期状態へ':'Reset appearance'}</button>
  </section>;
}
export function Team() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), { squad, owned } = useClub((s) => s.profile), [slot, setSlot] = useState<Slot | null>(null), [kind, setKind] = useState<'taker' | 'keeper'>('taker'), [open, setOpen] = useState<Card | null>(null);
  const list = CARDS.filter((c) => c.kind === kind).sort((a, b) => Number(!!owned[b.id]) - Number(!!owned[a.id]) || b.rarity - a.rarity || strengthOf(b, owned[b.id] ?? 1) - strengthOf(a, owned[a.id] ?? 1)), mine = [squad.keeper, ...squad.takers], chosen = slot === null ? null : cardOf(slotCard(squad, slot))!;
  const assign = (c: Card, at: Slot) => { void ctl.club.squad(place(squad, at, c.id)); setSlot(null); };
  const pick = (c: Card) => { if (slot !== null && owned[c.id] && (c.kind === 'keeper') === slot < 0) assign(c, slot); else setOpen(c); };
  if (open) return <CardDetail card={open} onClose={() => setOpen(null)} using={mine.includes(open.id)} onUse={owned[open.id] ? () => { assign(open, open.kind === 'keeper' ? -1 : weakest(squad, owned)); setOpen(null); } : undefined} />;
  return (
    <Panel wide docked title={t('cards')} aside={<span className="worth"><Purse /><span className="power"><small>{t('strength')}</small>{squadStrength(squad, owned)}</span></span>}>
      <Cosmetics /><section><SquadRow squad={squad} owned={owned} slot={slot} onPick={(i) => { setSlot(slot === i ? null : i); setKind(i < 0 ? 'keeper' : 'taker'); }} />{chosen ? <button className="line" onClick={() => setOpen(chosen)}><b>{t('trainWho', { name: chosen.profile.name[lang] })}</b><span>{t('orSwap')}</span></button> : <p className="note">{t('pickSlot')} {t('orderNote')}</p>}</section>
      <section><div className="tabs">{(['taker', 'keeper'] as const).map((k) => <button key={k} aria-pressed={k === kind} onClick={() => { setKind(k); if (slot !== null && (slot < 0) !== (k === 'keeper')) setSlot(null); }}>{t(k === 'taker' ? 'takers' : 'keepers')}</button>)}<span>{t('collected', { n: collected(owned), m: CARDS.length })}</span></div>
        <div className="album">{list.map((c) => <button key={c.id} className={mine.includes(c.id) ? 'used' : ''} onClick={() => pick(c)}><CardFace card={c} level={owned[c.id] ?? 1} hidden={!owned[c.id]} />{mine.includes(c.id) && <small>{t('inTeam')}</small>}</button>)}</div></section>
    </Panel>
  );
}
function weakest(s: Squad, owned: Readonly<Record<string, number>>): number { let at = 0, low = Infinity; s.takers.forEach((id, i) => { const v = strengthOf(cardOf(id)!, owned[id] ?? 1); if (v < low) { low = v; at = i; } }); return at; }

