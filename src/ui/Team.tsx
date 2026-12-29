import { useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react';
import {DIFFICULTY_ORDER} from '../core/difficulty';
import type {Difficulty} from '../core/types';
import {cardAllForms} from '../core/cardRecentForm';
import { ClubError, useClub } from '../app/club';
import { useGame } from '../app/store';
import type { ApiError } from '../core/account';
import { cardOf, CARDS, figuresOf, MAX_FIGURE, MAX_LEVEL, PER_LEVEL, squadStrength, strengthOf, type Card, type Squad } from '../core/cards';
import { collected, trainPrice, trainPriceToMax } from '../core/economy';
import { CardFace, figureKeys, Stars } from './Card';
import { CardShare } from './CardShare';
import { SquadSuggestion } from './SquadSuggestion';
import { ALBUM_PAGE_SIZE, AlbumFilters, useAlbum } from './AlbumFilters';
import { useCtl, useMenuNav, useT } from './hooks';
import { formKey, KickIcon, kickKey } from './Kicks';
import { trainable } from './Dock';
import { useGemsToo } from './Store';
import type { Pay } from '../core/shop';
import { Panel, Purse } from './Menus';
import { cardText, type Key } from '../i18n';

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
  const p = useClub((s) => s.profile);
  return <div className="squad">{[-1, 0, 1, 2, 3, 4].map((i) => { const c = cardOf(slotCard(squad, i))!, face = <><CardFace card={c} level={owned[c.id] ?? 1} /><small>{i < 0 ? 'GK' : i + 1}</small></>; return onPick ? <button key={i} aria-pressed={slot === i} data-up={trainable(p, c.id) ? '' : undefined} onClick={() => onPick(i)}>{face}</button> : <div key={i}>{face}</div>; })}</div>;
}

/** A sure level for coins. Celebrate the confirmed change, never a refresh
 * or an optimistic level inferred from the price button. */
function Training({ card, level, main }: { card: Card; level: number; main: boolean }) {
  const t=useT(),ctl=useCtl(),coins=useClub(s=>s.profile.coins),gems=useClub(s=>s.profile.gems),gemsToo=useGemsToo(),online=useClub(s=>s.net==='online');
  const [busy,setBusy]=useState(false),[why,setWhy]=useState<ApiError|null>(null),[gain,setGain]=useState<{from:number;to:number}|null>(null),pending=useRef(false),active=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const price=trainPrice(card,level),earned=gain?.to===level?gain:null,max=earned?.to===MAX_LEVEL,gainRef=useRef<HTMLDivElement>(null);
  // On a short screen a longer translation can replace the clicked button
  // below the fold. Reveal only the newly confirmed feedback, not passive refreshes.
  useLayoutEffect(()=>{if(earned)gainRef.current?.scrollIntoView?.({block:'nearest',inline:'nearest'});},[earned]);
  const train=async(pay:Pay='coins')=>{
    const before=useClub.getState();
    if(pending.current||before.net!=='online'||price===null||before.profile.owned[card.id]!==level||before.profile[pay]<price)return;
    pending.current=true;setBusy(true);setWhy(null);setGain(null);
    try{
      const result=await ctl.club.train(card.id,pay),live=useClub.getState().profile,after=result.owned[card.id];
      if(active.current&&result.id===before.profile.id&&live.id===result.id&&after===level+1&&live.owned[card.id]===after){
        setGain({from:level,to:after});ctl.sound(after===MAX_LEVEL?'cheer':'confirm');
      }
    }catch(e){if(active.current)setWhy(e instanceof ClubError?e.why:'busy');}
    finally{pending.current=false;if(active.current)setBusy(false);}
  };
  if(!earned&&(!online||price===null))return null;
  return <div className="training">
    {earned&&<div ref={gainRef} className="training-gain" data-max={max} key={earned.to} role="status">
      <b>{t('levelUp')}{max&&<span className="training-max-medal">MAX</span>}</b>
      <span>{t('strength')} <strong>{strengthOf(card,earned.from)} → {strengthOf(card,earned.to)}</strong></span>
    </div>}
    {online&&price!==null&&<><button className={main?'big':'line'} data-primary={main?'':undefined} disabled={busy||coins<price} onClick={()=>void train()}><b>{t('trainTo',{n:level+1})}</b><span><em className="coin">{price.toLocaleString()}</em> {t('trainD',{n:PER_LEVEL})}</span></button>
      {gemsToo&&<button className="line" disabled={busy||gems<price} onClick={()=>void train('gems')}><b>{t('trainGems')}</b><em className="gem">{price.toLocaleString()}</em></button>}
      {why&&<p className="warn" role="alert">{t(`e_${why}` as Key)}</p>}</>}
  </div>;
}

function CardRecentForm({card,level}:{card:Card;level:number}){
  const t=useT(),records=useGame(s=>s.records),preferred=useGame(s=>s.settings.difficulty);
  const forms=useMemo(()=>cardAllForms(records,card.id),[records,card.id]),[picked,setPicked]=useState<number|null>(null),[pickedDifficulty,setPickedDifficulty]=useState<Difficulty|null>(null);
  if(!forms.length)return null;
  const difficulties=DIFFICULTY_ORDER.filter(d=>d===preferred||forms.some(f=>f.difficulty===d)),difficulty=pickedDifficulty&&difficulties.includes(pickedDifficulty)?pickedDifficulty:preferred;
  const rows=forms.filter(f=>f.difficulty===difficulty);
  const levels=[...new Set([...rows.map(f=>f.level),level])].sort((a,b)=>a-b),active=picked!==null&&levels.includes(picked)?picked:level;
  const form=rows.find(f=>f.level===active)??{attempts:0,success:0};
  const percent=form.attempts?Math.round(form.success*100/form.attempts):null;
  return <div className="card-form" aria-label={t('stats')}>
    <h3>{t('stats')} · {t('cpu')} · {t('levelN',{n:active})} · {t(difficulty)}</h3>
    {difficulties.length>1&&<div className="card-form-difficulties" role="group" aria-label={t('difficulty')}>{difficulties.map(d=><button key={d} aria-pressed={d===difficulty} onClick={()=>{setPickedDifficulty(d===preferred?null:d);setPicked(null);}}>{t(d)}</button>)}</div>}
    {levels.length>1&&<div className="card-form-levels" role="group" aria-label={t('stats')}>{levels.map(l=><button key={l} aria-pressed={l===active} onClick={()=>setPicked(l===level?null:l)}>{t('levelN',{n:l})}</button>)}</div>}
    <div><b>{t(card.kind==='taker'?'goals':'saves')} {form.success}/{form.attempts}</b><strong>{percent===null?'–':`${percent}%`}</strong></div>
    <i aria-hidden="true"><u style={{width:`${percent??0}%`}}/></i>
    <small>{t('cardFormScope')}{card.kind==='keeper'&&<> · {t('formScope')}</>}</small>
  </div>;
}

interface LineupComparison { card: Card; level: number; slot: Slot; teamBefore: number; teamAfter: number }
export interface Offer { price: number; busy: boolean; why: ApiError | null; onBuy: (pay: Pay) => void }
/** Everything about one card. The character stands on the pitch behind it; a tap on a figure says what it does. `offer`: it is for sale right now. */
export function CardDetail({ card, onClose, onUse, using, offer, compare,onTrial,onTrialMax,trialFirst=false }: { card: Card; onClose: () => void; onUse?: (() => void) | undefined; using?: boolean | undefined; offer?: Offer | undefined; compare?: LineupComparison;onTrial?:()=>void;onTrialMax?:()=>void;trialFirst?:boolean }) {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), level = useClub((s) => s.profile.owned[card.id]), coins = useClub((s) => s.profile.coins), gems = useClub((s) => s.profile.gems), gemsToo = useGemsToo(), p = card.profile, f = figuresOf(card, level ?? 1), [told, setTold] = useState<Key | null>(null); useMenuNav(true, onClose);
  const account=useClub(s=>s.profile.id),max=level===MAX_LEVEL;
  useEffect(() => { ctl.showcase(card.id,max); return () => ctl.showcase(null); }, [ctl, card.id,max]);
  const previous = compare && figuresOf(compare.card, compare.level);
  const projected=level&&level<MAX_LEVEL&&!offer?figuresOf(card,MAX_LEVEL):null;
  const trial=onTrial&&<button className="line card-trial" data-primary={trialFirst?'':undefined} onClick={onTrial}><b>{t('cardTrial')}{!level&&<> · {t('levelN',{n:1})}{!trialFirst&&<> · {t('notOwned')}</>}</>}</b><small>{t('cardTrialD')}</small></button>;
  return (
    <main className={`detail r${card.rarity}${max?" max-level":""}`} data-menu>
      <button className="back" onClick={onClose}>{t('back')}</button><span className="purse"><Purse /></span>
      <section>
        <h2>{cardText(lang, p, 'name')}</h2><p className="tag"><Stars n={card.rarity} /> {cardText(lang, p, 'tag')}</p>
        {level ? <p className="lvl" key={level}><b>{t('levelN', { n: level })}</b>{max&&<span className="max-badge">MAX</span>}{Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} data-on={i < level} />)}<strong>{strengthOf(card, level)}</strong></p> : <p className="lvl">{t('notOwned')}</p>}
        {trialFirst&&trial}
        {offer && <div className="training"><button className="big" data-primary={trialFirst&&onTrial?undefined:''} disabled={offer.busy || coins < offer.price} onClick={() => offer.onBuy('coins')}><b>{t(level ? 'buyLevel' : 'buy')}</b><span><em className="coin">{offer.price.toLocaleString()}</em></span></button>{gemsToo && <button className="line" disabled={offer.busy || gems < offer.price} onClick={() => offer.onBuy('gems')}><b>{t('buyGems')}</b><em className="gem">{offer.price.toLocaleString()}</em></button>}{offer.why && <p className="warn" role="alert">{t(`e_${offer.why}` as Key)}</p>}</div>}
        {compare && <div className="lineup-compare"><small>{compare.slot < 0 ? 'GK' : `#${compare.slot + 1}`} · {t('inTeam')} · {cardText(lang, compare.card.profile, 'name')}</small><b>{t('strength')} {strengthOf(compare.card, compare.level)} → {strengthOf(card, level ?? 1)}</b><small className="lineup-team-strength">{t('inTeam')} · {t('strength')} {compare.teamBefore} → {compare.teamAfter}</small></div>}
        {level && !offer ? <Training key={account+":"+card.id} card={card} level={level} main={(!trialFirst||!onTrial)&&(!onUse||!!using)} /> : null}
        {level && projected && <div className="training-plan">
          <div><span>{t('trainMaxCost')}</span><strong className="coin">{trainPriceToMax(card,level).toLocaleString()}</strong></div>
          <div><span>{t('strength')}</span><strong dir="ltr">{strengthOf(card,level)} → {strengthOf(card,MAX_LEVEL)}</strong></div>
          <details className="training-projection" key={account+':'+card.id}>
            <summary>MAX · {t('details')}</summary>
            <ul>{figureKeys(card).map((k,i)=><li key={k}><span>{t(k)}</span><strong dir="ltr">{f[i]} → {projected[i]}</strong></li>)}</ul>
          </details>
        </div>}

        {onUse && (using ? <p className="note">{t('inTeam')}</p> : <button className="big" data-primary onClick={onUse}><b>{t('putIn')}</b></button>)}
        {!trialFirst&&trial}
        {onTrialMax&&level&&level<MAX_LEVEL&&!offer&&<button className="line card-trial-max" onClick={onTrialMax}><b>{t('cardTrialMax')}</b><small>{t('cardTrialMaxD')}</small></button>}
        {level&&!offer&&<CardRecentForm key={'form-'+card.id} card={card} level={level}/>}
        <ul className={`figures${compare ? ' comparing' : ''}`}>{figureKeys(card).map((k, i) => { const delta = previous ? f[i]! - previous[i]! : null; return <li key={k}><button aria-expanded={told === k} onClick={() => setTold(told === k ? null : k)}><b>{t(k)}</b><i><u style={{ width: `${(f[i]! / MAX_FIGURE) * 100}%` }} /></i><strong>{f[i]}</strong>{delta !== null && <span className="figure-delta" data-sign={Math.sign(delta)}>{delta > 0 ? '+' : ''}{delta}</span>}{told === k && <small>{t(k.replace('f_', 'fx_') as Key)}</small>}</button></li>; })}</ul>
        {card.kind === 'taker' && <p className="skill"><span><KickIcon kind={card.signature} />{t(kickKey(card.signature))}</span><span>{t('form')}: {t(formKey(card.profile.form))}</span></p>}
        {card.kind === 'taker' && <p className="note">{t('formHow')}</p>}
        {level&&<CardShare key={'share-'+card.id} card={card} level={level}/>}
      </section>
    </main>
  );
}

export function Team() {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang), { squad, owned } = useClub((s) => s.profile);
  const [returning]=useState(()=>useGame.getState().teamReturn),returned=returning?cardOf(returning.id):null;
  const [slot, setSlot] = useState<Slot | null>(returned?returning!.slot:null), [kind, setKind] = useState<'taker' | 'keeper'>(returned?.kind??'taker'), [open, setOpen] = useState<Card | null>(returned??null);
  // Consume once after the card is reopened, so unrelated visits start normally.
  useEffect(()=>{if(returning&&useGame.getState().teamReturn===returning)useGame.getState().set({teamReturn:null});},[returning]);
  const album = useAlbum(kind, owned, lang,returned?returning?.album:undefined), list = album.visible, mine = [squad.keeper, ...squad.takers], chosen = slot === null ? null : cardOf(slotCard(squad, slot))!;
  const section=useRef<HTMLElement>(null),scrollRestore=useRef<number|null>(returned?returning?.album?.scrollTop??null:null);
  const openCard=(c:Card)=>{
    scrollRestore.current=section.current?.closest<HTMLElement>('.body')?.scrollTop??0;
    setOpen(c);
  };
  // The panel was unmounted while viewing the card or trial. Restore just its
  // previous scroll position after the filtered result has been laid out.
  useLayoutEffect(()=>{
    if(open||scrollRestore.current===null)return;
    const body=section.current?.closest<HTMLElement>('.body');
    if(body)body.scrollTop=scrollRestore.current;
    scrollRestore.current=null;
  },[open]);
  const assign = (c: Card, at: Slot) => { void ctl.club.squad(place(squad, at, c.id)); setSlot(null); };
  if (open) {
    const at = slot !== null && (open.kind === 'keeper') === (slot < 0) ? slot : null;
    // An album selection without an explicit position still has an actual
    // replacement target. Preview that exact target before committing it.
    const target = at ?? (open.kind === 'keeper' ? -1 : weakest(squad, owned));
    const current = cardOf(slotCard(squad, target));
    const using = at === null ? mine.includes(open.id) : current?.id === open.id;
    const compare = current && !using && owned[open.id]
      ? { card:current, level:owned[current.id]??1, slot:target,
          teamBefore:squadStrength(squad,owned),teamAfter:squadStrength(place(squad,target,open.id),owned) } : undefined;
    return <CardDetail card={open} onClose={() => setOpen(null)} compare={compare}
      using={using}
      onTrial={()=>ctl.startCardTrial(open.id,at??undefined,undefined,album.capture(scrollRestore.current??0))}
      onTrialMax={()=>ctl.startCardTrial(open.id,at??undefined,undefined,album.capture(scrollRestore.current??0),true)}
      onUse={owned[open.id] ? () => { assign(open,target); setOpen(null); } : undefined} />;
  }
  return (
    <Panel wide docked title={t('cards')} aside={<span className="worth"><Purse /><span className="power"><small>{t('strength')}</small>{squadStrength(squad, owned)}</span></span>}>
      <section><SquadRow squad={squad} owned={owned} slot={slot} onPick={(i) => { setSlot(slot === i ? null : i); setKind(i < 0 ? 'keeper' : 'taker'); }} />{chosen ? <button className="line" onClick={() => openCard(chosen)}><b>{t('trainWho', { name: cardText(lang, chosen.profile, 'name') })}</b></button> : <SquadSuggestion />}</section>
      <section ref={section}><div className="tabs">{(['taker', 'keeper'] as const).map((k) => <button key={k} aria-pressed={k === kind} onClick={() => { setKind(k); if (slot !== null && (slot < 0) !== (k === 'keeper')) setSlot(null); }}>{t(k === 'taker' ? 'takers' : 'keepers')}</button>)}<span>{t('collected', { n: collected(owned), m: CARDS.length })}</span></div><AlbumFilters album={album} />
        <div className="album">{list.map(c=>{
          const level=owned[c.id],using=mine.includes(c.id),name=level?cardText(lang,c.profile,'name'):null;
          const signature=level&&c.kind==='taker'?t(kickKey(c.signature)):null,form=level&&c.kind==='taker'?t(formKey(c.profile.form)):null;
          const label=level?[name,`${t('strength')} ${strengthOf(c,level)}`,level===MAX_LEVEL?'MAX':null,signature?`${t('signatureT')}: ${signature}`:null,form?`${t('form')}: ${form}`:null,using?t('inTeam'):null].filter(Boolean).join(' · '):t('unknown');
          return <button key={c.id} className={using?'used':''} aria-label={label} onClick={()=>openCard(c)}>
            <CardFace card={c} level={level??1} hidden={!level}/>
            {name&&<span className="album-caption" aria-hidden="true">
              <strong className="album-player-name">{name}</strong>
              {signature&&<span className="album-signature"><i>★</i> {signature}</span>}
              {form&&<span className="album-form">{form}</span>}
            </span>}
            {using&&<small aria-hidden="true">✓</small>}
          </button>;
        })}</div>
        {album.remaining>0&&<button className="line album-more" onClick={album.showMore}><b>{t('albumMore',{n:Math.min(ALBUM_PAGE_SIZE,album.remaining)})}</b></button>}</section>
    </Panel>
  );
}
function weakest(s: Squad, owned: Readonly<Record<string, number>>): number { let at = 0, low = Infinity; s.takers.forEach((id, i) => { const v = strengthOf(cardOf(id)!, owned[id] ?? 1); if (v < low) { low = v; at = i; } }); return at; }

