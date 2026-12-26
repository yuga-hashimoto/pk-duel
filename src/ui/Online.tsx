import { useEffect, useState } from 'react';
import type { FriendList } from '../core/account';
import { useClub } from '../app/club';
import { useGame } from '../app/store';
import { cardOf, squadStrength } from '../core/cards';
import { affordable, PIGGY } from '../core/economy';
import { EMOTES, other, type PlayerInfo } from '../core/duel/protocol';
import { progress, tierOf, TIERS } from '../core/rating';
import { table, type Key } from '../i18n';
import { Avatar, Shun } from './Avatar';
import { CardFace } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';
import { NetGate, Panel, Streak } from './Menus';
import { Gain } from './Scout';

export function TierBadge({ rating, big }: { rating: number; big?: boolean }) { const t = useT(), tier = tierOf(rating); return <span className={`tier ${tier.id} ${big ? 'large' : ''}`}><i />{t(`tier_${tier.id}`)}<b>{rating}</b></span>; }
export function TierBar({ rating }: { rating: number }) { const t = useT(), i = TIERS.indexOf(tierOf(rating)), next = TIERS[i + 1]; return <div className="tierbar"><i><u style={{ width: `${progress(rating) * 100}%` }} /></i><small>{next ? t('toNext', { n: next.from - rating }) : t('topTier')}</small></div>; }

/** Waiting for an opponent, and the page for friends. */
function FriendsList() {
  const ctl=useCtl(), ja=useGame(s=>s.lang==='ja'), [list,setList]=useState<FriendList|null>(null), [error,setError]=useState(false);
  useEffect(()=>{let active=true; const load=()=>void ctl.club.friends().then(x=>{if(active)setList(x);},()=>{if(active)setError(true);}); load(); const tick=setInterval(load,5000); return ()=>{active=false;clearInterval(tick);};},[ctl]);
  const action=(id:string,a:string)=>void ctl.club.friendAction(id,a).then(setList,()=>setError(true));
  return <section className="history"><h3>{ja?'フレンド一覧':'Friends'}</h3>{error&&<p role="alert">{ja?'通信エラー':'Network error'}</p>}{list&&<><label><input type="checkbox" checked={list.visible} onChange={e=>void ctl.club.visibility(e.target.checked).then(setList,()=>setError(true))}/>{ja?'承認済みの友達にオンライン状態を公開':'Share availability with approved friends'}</label><ol>{list.rows.map(r=><li key={r.id}><b>{r.name} · {ja?({incoming:'承認待ち',outgoing:'申請中',friend:'フレンド',blocked:'ブロック済み'}[r.state]):r.state} {r.state==='friend'&&r.available?'●':''}</b>{r.state==='incoming'&&<><button onClick={()=>action(r.id,'accept')}>{ja?'承認':'Accept'}</button><button onClick={()=>action(r.id,'decline')}>{ja?'拒否':'Decline'}</button></>}{r.state==='friend'&&<><button disabled={!r.available} onClick={()=>void ctl.seek({mode:'friend',target:r.id})}>{ja?'招待':'Invite'}</button>{r.invite&&<><button onClick={()=>void ctl.seek({mode:'friend',code:r.invite!})}>{ja?'対戦を承諾':'Join invitation'}</button><button onClick={()=>void ctl.club.declineInvite(r.id).then(setList,()=>setError(true))}>{ja?'招待を辞退':'Decline invitation'}</button></>}<button onClick={()=>action(r.id,'remove')}>{ja?'削除':'Remove'}</button></>}{r.state==='blocked'?<button onClick={()=>action(r.id,'unblock')}>{ja?'解除':'Unblock'}</button>:<button onClick={()=>action(r.id,'block')}>{ja?'ブロック':'Block'}</button>}</li>)}</ol></>}</section>;
}
export function Lobby() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel), venue = useGame((s) => s.settings.venue), { coins, rookie } = useClub((s) => s.profile), [code, setCode] = useState('');
  const back = () => { ctl.cancelSeek(); useGame.getState().set({ screen: 'title' }); }, stake = affordable(coins, venue, rookie)?.stake;
  if (duel?.phase === 'seeking') return (
    <main className="seek" data-menu><i className="radar" /><h2>{t(duel.code ? 'yourCode' : 'seeking')}</h2>{duel.code ? <p className="code">{duel.code}</p> : duel.mode === 'ranked' && <>{stake && <p className="pot"><span className="coin">{(stake * 2).toLocaleString()}</span></p>}<p>{t('seekingD')} · {useGame.getState().lang==='ja'?'自己負担':'Entry cost'} {rookie?0:stake??0}</p></>}<button onClick={() => (duel.mode === 'ranked' ? back() : ctl.cancelSeek())} data-primary>{t('cancel')}</button></main>
  );
  return (
    <Panel docked title={t('friends')} onBack={back}>
      <NetGate>
        {duel?.phase === 'failed' && <p className="warn" role="alert">{t(`e_${duel.why ?? 'busy'}` as Key)}</p>}
        <FriendsList /><section className="friends"><p className="note">{t('friendD')}</p><div><button className="big" data-primary onClick={() => void ctl.seek({ mode: 'friend' })}><b>{t('makeCode')}</b></button><form onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void ctl.seek({ mode: 'friend', code }); }}><input inputMode="numeric" autoComplete="off" maxLength={4} placeholder="0000" aria-label={t('enterCode')} value={code} onChange={(e) => setCode(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4))} /><button className="line" disabled={code.length !== 4}><b>{t('joinCode')}</b></button></form></div></section>
      </NetGate>
    </Panel>
  );
}

/** Teams of the house have a name in both languages; people's names are shown as they are. */
export const useTeamName = () => { const t = useT(); return (p: PlayerInfo): string => { const k = p.id.replace(':', '_'); return p.id.startsWith('house:') && k in table ? t(k as Key) : p.name; }; };

function Side({ p, cpu, side }: { p: PlayerInfo; cpu: boolean; side: 'mine' | 'theirs' }) {
  const t = useT(), named = useTeamName();
  return <section className={side}><header><Avatar avatar={p.avatar ?? ''} fallback={p.squad.takers[0]!} /><h2>{named(p)}</h2><TierBadge rating={p.rating} />{cpu && <em>{t('cpuDriven')}</em>}<span className="power"><small>{t('strength')}</small>{squadStrength(p.squad, p.levels)}</span></header><div>{[p.squad.keeper, ...p.squad.takers].map((id, i) => <span key={id} style={{ animationDelay: `${(side === 'mine' ? 0.15 : 0.75) + i * 0.09}s` }}><CardFace card={cardOf(id)!} level={p.levels[id] ?? 1} size="mini" /></span>)}</div></section>;
}
/** Both teams, before the first kick. */
export function Versus() {
  const t = useT(), d = useGame((s) => s.duel), m = d?.match; if (d?.phase !== 'versus' || !m) return null;
  return <div className="versus"><Side p={m.players[other(m.seat)]} cpu={m.cpu === other(m.seat)} side="theirs" /><strong>{t('versus')}{m.stake > 0 && <span className="coin">{(m.stake * 2).toLocaleString()}</span>}</strong><Side p={m.players[m.seat]} cpu={false} side="mine" /></div>;
}

/** The two cards of this kick, shown while everybody takes their place. */
export function Matchup() {
  const h = useGame((s) => s.hud), owned = useClub((s) => s.profile.owned), m = useGame((s) => s.duel?.match);
  if (!h.intro || !h.taker || !h.goalie || h.tutorial) return null;
  const mine = h.role === 'shooter' ? h.taker : h.goalie, level = (id: string) => (m ? m.players[id === mine ? m.seat : other(m.seat)].levels[id] : id === mine ? owned[id] : 1) ?? 1;
  return <div className="matchup">{[h.taker, h.goalie].map((id, i) => <span key={i} className={id === mine ? 'mine' : ''}><CardFace card={cardOf(id)!} level={level(id)} /></span>)}</div>;
}

/** Stamps, and what happens to the connection. */
export function DuelBits() {
  const t = useT(), ctl = useCtl(), d = useGame((s) => s.duel), [open, setOpen] = useState(false); if (!d?.match) return null;
  const them = d.emotes[other(d.match.seat)], me = d.emotes[d.match.seat];
  return (
    <>
      {(d.away || d.broken) && <p className="line-lost" role="status">{t(d.broken ? 'brokenT' : 'awayT')}</p>}
      {them && <span className="emote them" key={`t${them.at}`}>{EMOTES[them.i]}</span>}{me && <span className="emote me" key={`m${me.at}`}>{EMOTES[me.i]}</span>}
      <div className="stamps">{open && EMOTES.map((e, i) => <button key={e} onPointerDown={(x) => x.stopPropagation()} onClick={() => { ctl.emote(i); setOpen(false); }}>{e}</button>)}<button aria-label={t('stamps')} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '×' : '💬'}</button></div>
    </>
  );
}

/** The result, what it brought, and the next match one tap away: against the same person, or somebody else. */
export function DuelResult() {
  const t = useT(), ctl = useCtl(), d = useGame((s) => s.duel), h = useGame((s) => s.hud), p = useClub((s) => s.profile), rating = p.rating, venue = useGame((s) => s.settings.venue), ja = useGame((s) => s.lang === 'ja'); useMenuNav(true); const [friendSent,setFriendSent] = useState(false), named = useTeamName();
  if (!d?.result || !d.match) return null; const { won, reason, reward } = d.result, { seat, cpu } = d.match, n = (k: readonly boolean[]) => k.filter(Boolean).length, now = reward?.rating ?? rating, was = tierOf(now - (reward?.delta ?? 0)), tier = tierOf(now), absent = reason === 'absent';
  const them = d.match.players[other(seat)], { again } = d, open = d.mode !== 'weekly' && !absent && reason !== 'left' && again?.open !== false, mine = !!again?.wants[seat], theirs = !!again?.wants[other(seat)], card = reward?.card;
  const rookie = reward?.rookie?.left ?? p.rookie, cost = rookie ? 0 : d.match.stake, nextVenue = affordable(p.coins, venue, rookie), nextCost = d.mode !== 'ranked' ? 0 : rookie ? 0 : nextVenue?.stake, quote = (n: number | undefined) => n === undefined ? (ja ? '残高不足' : 'Insufficient coins') : (ja ? '自己負担 ' : 'Entry cost ') + n.toLocaleString();
  const next = () => d.mode === 'weekly' ? (ctl.quit(),useGame.getState().set({screen:'ranking'})) : d.mode === 'ranked' ? ctl.play(nextCost) : ctl.toLobby(), label = d.mode==='weekly' ? (ja?'週の順位へ':'Weekly ranking') : t(d.mode === 'ranked' ? 'findNext' : 'newCode');
  return (
    <main className={`final duel ${won ? 'good' : 'bad'}`} data-menu>
      <p className="faceoff">{[d.match.players[seat], them].flatMap((p, i) => [i ? <i key="vs">{t('versus')}</i> : null, <span key={p.id + i}><Avatar avatar={p.avatar ?? ''} fallback={p.squad.takers[0]!} /><b>{named(p)}</b></span>])}</p>
      <header><h2>{d.mode==='weekly' ? (ja?'チャレンジ結果':'Challenge result') : t(absent ? 'absentT' : won ? 'won' : 'lost')}</h2><p className="tally"><b>{n(h.you)}</b><i>–</i><b>{n(h.cpu)}</b></p></header>
      {d.mode==='weekly' && d.result.weeklyScore!==undefined && <p>{ja?'得点＋セーブ':'Goals + saves'}: {d.result.weeklyScore}/10</p>}
      {reason !== 'score' && <p>{t(absent ? 'absentD' : won ? 'leftWin' : 'leftLose')}</p>}
      {reward && <div className="gains"><span className={`coin ${reward.coins < 0 ? 'down' : ''}`}>{reward.coins >= 0 ? '+' : '−'}{Math.abs(reward.coins).toLocaleString()}</span>{reward.bonus > 0 && <em>{t('bonusN', { n: reward.bonus.toLocaleString() })}</em>}{reward.rookie && reward.rookie.coins > 0 && <em>{t('rookieN', { n: reward.rookie.coins })}</em>}<span className="rate"><TierBadge rating={now} /><b className={reward.delta >= 0 ? 'up' : 'down'}>{reward.delta >= 0 ? '+' : ''}{reward.delta}</b></span>{was !== tier && <strong className="promo">{t(`tier_${tier.id}`)}</strong>}</div>}
      {card && <div className="prize"><span><CardFace card={cardOf(card.id)!} level={card.level} /></span><p><b>{t('streakGift', { n: reward.streak })}</b><Gain d={card} /></p></div>}
      {reward && !card && <Streak n={reward.streak} />}
      {reward && <p className="bank"><b>{t('piggyT')}</b><i><u style={{ width: `${(reward.piggy / PIGGY.matches) * 100}%` }} /></i><span>{reward.piggy >= PIGGY.matches ? t('piggyFull') : `${reward.piggy} / ${PIGGY.matches}`}</span></p>}
      {d.mode==='friend' && cpu===null && reason==='score' && <button className="line" disabled={friendSent} onClick={()=>void ctl.club.friendAction(d.match!.players[other(seat)].id,'request').then(()=>setFriendSent(true),()=>undefined)}>{friendSent?(ja?'申請済み':'Requested'):(ja?'フレンド申請':'Friend request')}</button>}
      {reward?.rookie?.left === 0 && <p className="note">{t('rookieOver')}</p>}
      {open ? <button className="big" data-primary data-call={theirs && !mine ? '' : undefined} disabled={mine || p.coins < cost} onClick={() => ctl.rematch(cost)}><b>{t(mine ? 'againWait' : 'again')}</b><span>{t(theirs && !mine ? (cpu === null ? 'againAsked' : 'againCpu') : 'againD')} · {quote(cost)}</span></button>
        : <>{again?.why && reason === 'score' && <p className="note">{t(again.why === 'left' ? 'againLeft' : 'againCoins')}</p>}<button className="big" data-primary onClick={next} disabled={nextCost === undefined}><b>{label}</b><span>{quote(nextCost)}</span></button></>}
      <div className="links">{open && <button onClick={next} disabled={nextCost === undefined}>{label} · {quote(nextCost)}</button>}<button onClick={() => ctl.quit()}>{t('home')}</button></div>
      {them.id !== d.match.players[seat].id && <Shun key={them.id} target={them.id} onDone={() => ctl.leaveTable()} />}
    </main>
  );
}

