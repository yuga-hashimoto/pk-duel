import { useEffect, useRef, useState } from 'react';
import type { FriendList } from '../core/account';
import { Capacitor } from '@capacitor/core';
import { useClub } from '../app/club';
import { linkTo } from '../app/playLink';
import { shareNativeScore, shareScore } from '../app/shareScore';
import { withLink } from '../core/arrival';
import { CoinVideo } from './Store';
import { useGame,type Duel } from '../app/store';
import {duelRematchState,duelTableAvailable} from '../app/duelAvailability';
import { cardOf, squadStrength } from '../core/cards';
import { affordable, PIGGY, STREAK } from '../core/economy';
import { EMOTES, EMOTE_PRESETS, other, type EmotePreset, type PlayerInfo } from '../core/duel/protocol';
import { progress, tierOf, TIERS } from '../core/rating';
import { table, type Key } from '../i18n';
import { Avatar, Shun } from './Avatar';
import { CardFace } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';
import { NetGate, Panel } from './Menus';
import { ResultActions } from './ResultActions';
import { Board, Headline } from './ResultView';
import { Gain } from './Scout';

export function TierBadge({ rating, big }: { rating: number; big?: boolean }) { const t = useT(), tier = tierOf(rating); return <span className={`tier ${tier.id} ${big ? 'large' : ''}`}><i />{t(`tier_${tier.id}`)}<b>{rating}</b></span>; }
export function TierBar({ rating }: { rating: number }) { const t = useT(), i = TIERS.indexOf(tierOf(rating)), next = TIERS[i + 1]; return <div className="tierbar"><i><u style={{ width: `${progress(rating) * 100}%` }} /></i><small>{next ? t('toNext', { n: next.from - rating }) : t('topTier')}</small></div>; }

/** Waiting for an opponent, and the page for friends. */
interface FriendRequests {active:boolean;revision:number;reading:number|null;writing:number|null}
function FriendsList() {
  const t=useT(),ctl=useCtl(),[list,setList]=useState<FriendList|null>(null),[error,setError]=useState(false),[mutating,setMutating]=useState(false);
  const requests=useRef<FriendRequests|null>(null);
  useEffect(()=>{
    const state:FriendRequests={active:true,revision:0,reading:null,writing:null};requests.current=state;
    const load=async()=>{
      if(!state.active||state.reading!==null||state.writing!==null)return;
      const id=++state.revision;state.reading=id;
      try{
        const next=await ctl.club.friends();
        if(state.active&&state.revision===id){setList(next);setError(false);}
      }catch{
        if(state.active&&state.revision===id)setError(true);
      }finally{if(state.reading===id)state.reading=null;}
    };
    void load();const tick=setInterval(()=>void load(),5000);
    return ()=>{state.active=false;clearInterval(tick);};
  },[ctl]);
  // An explicit social action is newer than a pending poll. Ignore the old
  // snapshot, and do not start another read until the mutation settles.
  const mutate=async(task:()=>Promise<FriendList>)=>{
    const state=requests.current;if(!state?.active||state.writing!==null)return;
    const id=++state.revision;state.writing=id;setMutating(true);
    try{
      const next=await task();
      if(state.active&&state.revision===id){setList(next);setError(false);}
    }catch{if(state.active&&state.revision===id)setError(true);}
    finally{if(state.writing===id)state.writing=null;if(state.active)setMutating(false);}
  };
  const action=(id:string,a:string)=>void mutate(()=>ctl.club.friendAction(id,a));
  return <section className="history" aria-busy={mutating}><h3>{t('friendsList')}</h3>
    {error&&<p role="alert">{t('netError')}</p>}{list&&<>
      <label><input type="checkbox" checked={list.visible} disabled={mutating} onChange={e=>{const visible=e.target.checked;void mutate(()=>ctl.club.visibility(visible));}}/>{t('shareOnline')}</label>
      <ol>{list.rows.map(r=><li key={r.id}><b>{r.name} · {t(`rel_${r.state}`)} {r.state==='friend'&&r.available?'●':''}</b>
        {r.state==='incoming'&&<><button disabled={mutating} onClick={()=>action(r.id,'accept')}>{t('accept')}</button><button disabled={mutating} onClick={()=>action(r.id,'decline')}>{t('decline')}</button></>}
        {r.state==='friend'&&<><button disabled={mutating||!r.available} onClick={()=>void ctl.seek({mode:'friend',target:r.id})}>{t('invite')}</button>
          {r.invite&&<><button disabled={mutating} onClick={()=>void ctl.seek({mode:'friend',code:r.invite!})}>{t('joinInvite')}</button><button disabled={mutating} onClick={()=>void mutate(()=>ctl.club.declineInvite(r.id))}>{t('declineInvite')}</button></>}
          <button disabled={mutating} onClick={()=>action(r.id,'remove')}>{t('unfriend')}</button></>}
        {r.state==='blocked'?<button disabled={mutating} onClick={()=>action(r.id,'unblock')}>{t('unblock')}</button>:<button disabled={mutating} onClick={()=>action(r.id,'block')}>{t('block')}</button>}
      </li>)}</ol></>}
  </section>;
}
/** The public room code is not the account's private transfer token. */
function InviteCode({code}:{code:string}){
  const t=useT(),input=useRef<HTMLInputElement>(null),[copied,setCopied]=useState(false);
  const copy=async()=>{
    setCopied(false);
    try{
      if(navigator.clipboard){await navigator.clipboard.writeText(code);setCopied(true);return;}
    }catch{/* Clipboard may be denied on a non-secure or native WebView. */}
    input.current?.focus();input.current?.select();
  };
  const link=linkTo('invite',code),pending=useRef(false);
  const send=async()=>{
    if(pending.current)return;pending.current=true;setCopied(false);
    try{
      const text=withLink(t('inviteText'),link),said=await (Capacitor.isNativePlatform()?shareNativeScore(text):shareScore(navigator,text));
      if(said==='copied')setCopied(true);else if(said==='manual')await copy();
    }finally{pending.current=false;}
  };
  return <>
    {link&&<button className="big send-invite" data-primary onClick={()=>void send()}><b>{t('inviteSend')}</b></button>}
    <input className="code" ref={input} aria-label={t('yourCode')} value={code} readOnly inputMode="none" dir="ltr" onFocus={e=>e.currentTarget.select()}/>
    <button className="copy-invite-code" data-primary={link?undefined:''} onClick={()=>void copy()}>{t('copy')}</button>
    <p className="invite-code-status" role="status">{copied?t('copied'):''}</p>
    {link&&<p className="invite-how">{t('inviteHow')}</p>}
  </>;
}
function Seeking({duel,stake,cancel}:{duel:Duel;stake?:number;cancel:()=>void}){
  const t=useT();useMenuNav(true,cancel);
  const code=duel.mode==='friend'&&duel.code&&/^\d{4}$/.test(duel.code)?duel.code:null;
  return <main className="seek" data-menu><i className="radar" /><h2>{t(code?'yourCode':'seeking')}</h2>
    {code?<InviteCode key={code} code={code}/>:duel.mode==='ranked'&&!!stake&&<p className="pot"><span className="coin">{(stake*2).toLocaleString()}</span></p>}
    <button onClick={cancel} data-primary={code?undefined:''}>{t('cancel')}</button></main>;
}

export function Lobby() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel), venue = useGame((s) => s.settings.venue), { coins, rookie } = useClub((s) => s.profile), [code, setCode] = useState('');
  const back = () => { ctl.cancelSeek(); useGame.getState().set({ screen: 'title' }); }, stake = affordable(coins, venue, rookie)?.stake;
  if (duel?.phase === 'seeking') return <Seeking duel={duel} stake={stake} cancel={duel.mode==='ranked'?back:()=>ctl.cancelSeek()}/>;
  return (
    <Panel docked title={t('friends')} onBack={back}>
      {duel?.phase === 'failed' && <p className="warn" role="alert">{t(`e_${duel.why ?? 'busy'}` as Key)}</p>}
      <NetGate>
        <FriendsList /><section className="friends"><div><button className="big" data-primary onClick={() => void ctl.seek({ mode: 'friend' })}><b>{t('makeCode')}</b></button><form onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void ctl.seek({ mode: 'friend', code }); }}><input inputMode="numeric" autoComplete="off" maxLength={4} placeholder="0000" aria-label={t('enterCode')} value={code} onChange={(e) => setCode(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4))} /><button className="line" disabled={code.length !== 4}><b>{t('joinCode')}</b></button></form></div></section>
      </NetGate>
    </Panel>
  );
}

/** Teams of the house have a name in both languages; people's names are shown as they are. */
export const useTeamName = () => { const t = useT(); return (p: PlayerInfo): string => { const k = p.id.replace(':', '_'); return p.id.startsWith('house:') && k in table ? t(k as Key) : p.name; }; };

function Side({ p, side, cpu }: { p: PlayerInfo; side: 'mine' | 'theirs'; cpu?: boolean }) {
  const t = useT(), named = useTeamName();
  return <section className={side}><header><Avatar avatar={p.avatar ?? ''} fallback={p.squad.takers[0]!} /><h2>{named(p)}{cpu && <small className="versus-cpu">AI</small>}</h2><TierBadge rating={p.rating} /><span className="power"><small>{t('strength')}</small>{squadStrength(p.squad, p.levels)}</span></header><div>{[p.squad.keeper, ...p.squad.takers].map((id, i) => <span key={id} style={{ animationDelay: `${(side === 'mine' ? 0.15 : 0.75) + i * 0.09}s` }}><CardFace card={cardOf(id)!} level={p.levels[id] ?? 1} /></span>)}</div></section>;
}
const QUICK_LABELS = {hello:'quickHello', challenge:'quickChallenge', rematch:'quickRematch', goodGame:'quickGoodGame'} as const;
function QuickButtons({ phase, offerRematch=false, disabled=false, onSent }: { phase:'versus'|'result'; offerRematch?:boolean; disabled?: boolean; onSent?:()=>void }) {
  const t=useT(), ctl=useCtl();
  const send=(i:number,preset?:EmotePreset)=>{ if (ctl.emote(i,preset)) onSent?.(); };
  const presets:readonly EmotePreset[]=phase==='versus'?['hello','challenge']:offerRematch?['goodGame','rematch']:['goodGame'];
  return <div className="quick-buttons">
    <div className="quick-presets">{presets.map(p=><button key={p} disabled={disabled} onPointerDown={e=>e.stopPropagation()} onClick={()=>send(EMOTE_PRESETS[p],p)}>{t(QUICK_LABELS[p])}</button>)}</div>
    <div className="quick-emojis">{EMOTES.map((e,i)=><button key={i} disabled={disabled} aria-label={t(`stamp${i}` as Key)} title={t(`stamp${i}` as Key)} onPointerDown={x=>x.stopPropagation()} onClick={()=>send(i)}>{e}</button>)}</div>
  </div>;
}
function QuickMessages({cpu}: {cpu:boolean}) {
  const t=useT(), emotes=useGame(s=>s.emotes);
  return <div className="quick-messages">{emotes.map((e,i)=>e && <span key={i} role="status" data-message-side={i===0?'me':'them'}><small>{i===0?t('you'):cpu?'AI':t('opponent')}</small><b>{EMOTES[e.i]} {e.preset ? t(QUICK_LABELS[e.preset]) : ''}</b></span>)}</div>;
}
/** Whose line is down, and the whole seconds that are left to come back. */
function LineText({ d }: { d: Duel }) {
  const t = useT(), by = d.broken ? d.brokenBy : d.awayBy, [, tick] = useState(0);
  useEffect(() => { if (by === undefined) return; const x = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(x); }, [by]);
  return <>{t(d.broken ? 'brokenT' : 'awayT')}{by !== undefined && ` ${Math.max(0, Math.ceil((by - performance.now()) / 1000))}`}</>;
}
/** Both teams, before the first kick. */
export function Versus() {
  const t = useT(), d = useGame((s) => s.duel), m = d?.match; useMenuNav(d?.phase==='versus'); if (d?.phase !== 'versus' || !m) return null;
  const cpu=m.cpu===other(m.seat);
  return <div className="versus" data-menu><Side p={m.players[other(m.seat)]} side="theirs" cpu={cpu}/><div className="versus-center"><strong>{t('versus')}{m.stake > 0 && <span className="coin">{(m.stake * 2).toLocaleString()}</span>}</strong><QuickMessages cpu={cpu}/>{(d.broken||d.away)&&!d.tableClosed&&<p className="versus-connection" role="status"><LineText d={d}/></p>}<QuickButtons phase="versus" disabled={!duelTableAvailable(d)}/></div><Side p={m.players[m.seat]} side="mine" /></div>;
}
function ResultChat({cpu,disabled,offerRematch,expanded,onToggle}: {cpu:boolean;disabled:boolean;offerRematch:boolean;expanded:boolean;onToggle:(open:boolean)=>void}) {
  const t=useT();
  return <div className="duel-result-messages">
    <button className="quick-trigger" disabled={disabled} aria-expanded={expanded&&!disabled} aria-label={t('stamps')} onClick={()=>onToggle(!expanded)}>💬</button>
    <QuickMessages cpu={cpu}/>
    {expanded && !disabled && <div className="quick-popover"><QuickButtons phase="result" offerRematch={offerRematch} onSent={()=>onToggle(false)}/></div>}
  </div>;
}

/** The two cards of this kick, shown while everybody takes their place. */
export function Matchup() {
  const h = useGame((s) => s.hud), owned = useClub((s) => s.profile.owned), m = useGame((s) => s.duel?.match);
  if (!h.intro || !h.taker || !h.goalie || h.tutorial) return null;
  const mine = h.role === 'shooter' ? h.taker : h.goalie, level = (id: string) => (m ? m.players[id === mine ? m.seat : other(m.seat)].levels[id] : id === mine ? owned[id] : 1) ?? 1;
  return <div className="matchup">{[h.taker, h.goalie].map((id, i) => <span key={i} className={id === mine ? 'mine' : ''}><CardFace card={cardOf(id)!} level={level(id)} /></span>)}</div>;
}

/** What happens to the connection. */
export function DuelBits() {
  const d = useGame((s) => s.duel); if (!d?.match || !(d.away || d.broken)) return null;
  return <p className="line-lost" role="status"><LineText d={d}/></p>;
}

/** Reactions, in any match: the button, and what the two of you have just sent. */
export function Stamps() {
  const t = useT(), ctl = useCtl(), [me, them] = useGame((s) => s.emotes), [open, setOpen] = useState(false), mode = useGame((s) => s.hud.mode);
  if (mode === 'tutorial' || mode === 'practice') return null;
  return (
    <>
      {them && <span className="emote them" key={`t${them.at}`}>{EMOTES[them.i]}</span>}{me && <span className="emote me" key={`m${me.at}`}>{EMOTES[me.i]}</span>}
      <div className="stamps">{open && EMOTES.map((e, i) => <button key={e} aria-label={t(`stamp${i}` as Key)} title={t(`stamp${i}` as Key)} onPointerDown={(x) => x.stopPropagation()} onClick={() => { ctl.emote(i); setOpen(false); }}>{e}</button>)}<button aria-label={t('stamps')} aria-expanded={open} onPointerDown={(x) => x.stopPropagation()} onClick={() => setOpen(!open)}>{open ? '×' : '💬'}</button></div>
    </>
  );
}

/** The result, what it brought, and the next match one tap away: against the same person, or somebody else. */
export function DuelResult() {
  const t = useT(), ctl = useCtl(), d = useGame((s) => s.duel), h = useGame((s) => s.hud), p = useClub((s) => s.profile), rating = p.rating, venue = useGame((s) => s.settings.venue); useMenuNav(true); const [friendSent,setFriendSent] = useState(false), [chatOpen,setChatOpen]=useState(false), detail=useRef<HTMLDetailsElement>(null), named = useTeamName();
  const chatUnavailable=!duelTableAvailable(d);
  useEffect(()=>{if(chatUnavailable)setChatOpen(false);},[chatUnavailable]);
  if (!d?.result || !d.match) return null; const { won, reason, reward } = d.result, { seat, cpu } = d.match, now = reward?.rating ?? rating, was = tierOf(now - (reward?.delta ?? 0)), tier = tierOf(now), absent = reason === 'absent';
  const me = d.match.players[seat], them = d.match.players[other(seat)], { again } = d, state=duelRematchState(d),open=state==='ready',pending=state==='pending', mine = !!again?.wants[seat], theirs = !!again?.wants[other(seat)], card = reward?.card;
  const rookie = reward?.rookie?.left ?? p.rookie, cost = rookie ? 0 : d.match.stake, nextVenue = affordable(p.coins, venue, rookie), nextCost = d.mode !== 'ranked' ? 0 : rookie ? 0 : nextVenue?.stake;
  const next = () => d.mode === 'weekly' ? (ctl.quit(),useGame.getState().set({screen:'ranking'})) : d.mode === 'ranked' ? ctl.play(nextCost) : ctl.toLobby(), label = d.mode==='weekly' ? t('weeklyRank') : t(d.mode === 'ranked' ? 'findNext' : 'newCode');
  // Keep the rematch position while the server confirms availability, with an immediate alternate route.
  const rematch = open && p.coins >= cost, showRematch=rematch||(pending&&p.coins>=cost),onward = !showRematch && nextCost !== undefined, home = !showRematch && !onward, price = (n: number | undefined) => n ? <span className="coin">{n.toLocaleString()}</span> : null;
  const why = open && !rematch ? 'againCoins' : !open && again?.why && reason === 'score' ? (again.why === 'left' ? 'againLeft' : 'againCoins') : null;
  const side = (x: PlayerInfo, kicks: readonly boolean[]) => ({ name: named(x), ai:x===them&&cpu!==null, face: <Avatar avatar={x.avatar ?? ''} fallback={x.squad.takers[0]!} />, kicks }), into = (reward?.streak ?? 0) % STREAK.card;
  return (
    <main className={`final duel duel-result ${absent ? 'none' : won ? 'good' : 'bad'}`} data-menu>
      <div className="res-scroll">
        <div className="res-top">
          <Headline text={d.mode==='weekly' ? t('weeklyResult') : absent ? t('absentT') : won ? 'WIN' : 'LOSE'} />
          {!absent && <Board sides={[side(me, h.you), side(them, h.cpu)]} />}
          {d.mode==='weekly' && d.result.weeklyScore!==undefined && <p>{t('weeklyScore',{n:d.result.weeklyScore})}</p>}
          {reason !== 'score' && <p className="note">{t(absent ? 'absentD' : won ? 'leftWin' : 'leftLose')}</p>}
        </div>
        <div className="res-mid">
          {card && <div className="prize"><span><CardFace card={cardOf(card.id)!} level={card.level} /></span><p><b>{t('streakGift', { n: reward.streak })}</b><Gain d={card} /></p></div>}
          {reward && <div className="res-card gains">
            <div className="res-nums">
              <div><small>{t('coins')}</small><span className={`coin ${reward.coins < 0 ? 'down' : ''}`}>{reward.coins >= 0 ? '+' : '−'}{Math.abs(reward.coins).toLocaleString()}</span>{reward.bonus > 0 && <small>{t('r_bonus', { n: `+${reward.bonus.toLocaleString()}` })}</small>}</div>
              <div><small className={`tier ${tier.id}`}><i />{t(`tier_${tier.id}`)}</small><strong>{now}<em className={reward.delta >= 0 ? 'up' : 'down'}>{reward.delta >= 0 ? '+' : ''}{reward.delta}</em></strong><TierBar rating={now} /></div>
            </div>
            {was !== tier && <strong className="promo">{t(`tier_${tier.id}`)}</strong>}
            {!card && <p className="res-row"><span className="res-pips">{Array.from({ length: STREAK.card }, (_, i) => <i key={i} data-on={i < into} />)}</span><span className="res-rest">{t('streakCard', { n: STREAK.card - into, s: STREAK.stars })}</span></p>}
            <p className="res-row"><b>{t('piggyT')}</b><i><u style={{ width: `${(reward.piggy / PIGGY.matches) * 100}%` }} /></i><span>{reward.piggy} / {PIGGY.matches}</span></p>
          </div>}
          {d.mode==='ranked' && <CoinVideo />}
        </div>
      </div>
      <footer className="res-foot">
        {why && <p className="note">{t(why)}</p>}{!why&&!d.tableClosed&&(d.broken||d.away)&&<p className="duel-result-connection note" role="status"><LineText d={d}/></p>}
        <div className="duel-result-utility">
          {reason==='score' && d.mode!=='weekly' && <ResultChat cpu={cpu!==null} disabled={chatUnavailable} offerRematch={rematch} expanded={chatOpen} onToggle={v=>{if(v&&detail.current)detail.current.open=false;setChatOpen(v);}}/>}
          <details ref={detail} className="duel-result-details" onToggle={e=>{if(e.currentTarget.open)setChatOpen(false);}}>
            <summary>{t('details')}</summary>
            <div className="duel-result-detail-panel">
              {reason === 'score' && <ResultActions score={{ you: h.you, them: h.cpu, cpu: cpu!==null }} />}
              {d.mode==='friend' && cpu===null && reason==='score' && <button className="line" disabled={friendSent} onClick={()=>void ctl.club.friendAction(them.id,'request').then(()=>setFriendSent(true),()=>undefined)}>{t(friendSent?'friendAsked':'friendAsk')}</button>}
              {reward?.rookie?.left === 0 && <p className="note">{t('rookieOver')}</p>}
              {them.id !== me.id && cpu===null && <Shun key={them.id} target={them.id} onDone={() => ctl.leaveTable()} />}
            </div>
          </details>
        </div>
        {showRematch && <button className="big" data-primary data-call={rematch&&theirs && !mine ? '' : undefined} disabled={mine||pending} onClick={() => ctl.rematch(cost)}><b>{t(mine ? 'againWait' : 'again')}</b>{rematch&&theirs && !mine ? <span>{t('againAsked')}</span> : price(cost)}</button>}
        {onward && <button className="big" data-primary onClick={next}><b>{label}</b>{price(nextCost)}</button>}
        {home && <button className="big" data-primary onClick={() => ctl.quit()}><b>{t('home')}</b><span>{t('noFunds')}</span></button>}
        {!home && <div className="res-alt">{showRematch && <button onClick={next} disabled={nextCost === undefined}>{label}</button>}<button onClick={() => ctl.quit()}>{t('home')}</button></div>}
      </footer>
    </main>
  );
}
