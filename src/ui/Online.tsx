import { useState } from 'react';
import { useClub } from '../app/club';
import { useGame } from '../app/store';
import { cardOf, squadStrength } from '../core/cards';
import { EMOTES, other, type PlayerInfo } from '../core/duel/protocol';
import { progress, tierOf, TIERS } from '../core/rating';
import { table, type Key } from '../i18n';
import { CardFace } from './Card';
import { useCtl, useMenuNav, useT } from './hooks';
import { NetGate, Panel } from './Menus';
import { SquadRow } from './Team';

export function TierBadge({ rating, big }: { rating: number; big?: boolean }) { const t = useT(), tier = tierOf(rating); return <span className={`tier ${tier.id} ${big ? 'large' : ''}`}><i />{t(`tier_${tier.id}`)}<b>{rating}</b></span>; }
export function TierBar({ rating }: { rating: number }) { const t = useT(), i = TIERS.indexOf(tierOf(rating)), next = TIERS[i + 1]; return <div className="tierbar"><i><u style={{ width: `${progress(rating) * 100}%` }} /></i><small>{next ? t('toNext', { n: next.from - rating }) : t('topTier')}</small></div>; }

export function Lobby() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel), p = useClub((s) => s.profile), [code, setCode] = useState('');
  const back = () => { ctl.cancelSeek(); useGame.getState().set({ screen: 'title' }); };
  if (duel?.phase === 'seeking') return (
    <main className="seek" data-menu><i className="radar" /><h2>{t(duel.code ? 'yourCode' : 'seeking')}</h2>{duel.code ? <p className="code">{duel.code}</p> : duel.mode === 'ranked' && <p>{t('seekingD')}</p>}<button onClick={() => ctl.cancelSeek()} data-primary>{t('cancel')}</button></main>
  );
  return (
    <Panel wide title={t('online')} onBack={back} aside={<TierBadge rating={p.rating} />}>
      <NetGate>
        {duel?.phase === 'failed' && <p className="warn" role="alert">{t(`e_${duel.why ?? 'busy'}` as Key)}</p>}
        <SquadRow squad={p.squad} owned={p.owned} /><button className="more" onClick={() => useGame.getState().set({ screen: 'team' })}>{t('team')}</button>
        <section><button className="big" data-primary onClick={() => void ctl.seek('ranked')}><b>{t('ranked')}</b><span>{t('rankedD')}</span></button><TierBar rating={p.rating} /></section>
        <section className="friends"><h3>{t('friend')}</h3><p className="note">{t('friendD')}</p><div><button className="line" onClick={() => void ctl.seek('friend')}><b>{t('makeCode')}</b></button><form onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void ctl.seek('friend', code); }}><input inputMode="numeric" autoComplete="off" maxLength={4} placeholder="0000" aria-label={t('enterCode')} value={code} onChange={(e) => setCode(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4))} /><button className="line" disabled={code.length !== 4}><b>{t('joinCode')}</b></button></form></div></section>
      </NetGate>
    </Panel>
  );
}

/** Teams of the house have a name in both languages; people's names are shown as they are. */
export const useTeamName = () => { const t = useT(); return (p: PlayerInfo): string => { const k = p.id.replace(':', '_'); return p.id.startsWith('house:') && k in table ? t(k as Key) : p.name; }; };

function Side({ p, cpu, side }: { p: PlayerInfo; cpu: boolean; side: 'mine' | 'theirs' }) {
  const t = useT(), named = useTeamName();
  return <section className={side}><header><h2>{named(p)}</h2><TierBadge rating={p.rating} />{cpu && <em>{t('cpuDriven')}</em>}<span className="power"><small>{t('strength')}</small>{squadStrength(p.squad, p.levels)}</span></header><div>{[p.squad.keeper, ...p.squad.takers].map((id, i) => <span key={id} style={{ animationDelay: `${(side === 'mine' ? 0.15 : 0.75) + i * 0.09}s` }}><CardFace card={cardOf(id)!} level={p.levels[id] ?? 1} size="mini" /></span>)}</div></section>;
}
/** Both teams, before the first kick. */
export function Versus() {
  const t = useT(), d = useGame((s) => s.duel), m = d?.match; if (d?.phase !== 'versus' || !m) return null;
  return <div className="versus"><Side p={m.players[other(m.seat)]} cpu={m.cpu === other(m.seat)} side="theirs" /><strong>{t('versus')}</strong><Side p={m.players[m.seat]} cpu={false} side="mine" /></div>;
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

export function DuelResult() {
  const t = useT(), ctl = useCtl(), d = useGame((s) => s.duel), h = useGame((s) => s.hud), rating = useClub((s) => s.profile.rating); useMenuNav(true);
  if (!d?.result || !d.match) return null; const { won, reason, reward } = d.result, n = (k: readonly boolean[]) => k.filter(Boolean).length, now = reward?.rating ?? rating, was = tierOf(now - (reward?.delta ?? 0)), tier = tierOf(now);
  return (
    <main className={`final ${won ? 'good' : 'bad'}`} data-menu>
      <h2>{t(won ? 'won' : 'lost')}</h2>{reason === 'left' && <p>{t(won ? 'leftWin' : 'leftLose')}</p>}
      <p className="tally"><b>{n(h.you)}</b><i>–</i><b>{n(h.cpu)}</b></p>
      {reward && <div className="gains"><TierBadge rating={now} big /><b className={reward.delta >= 0 ? 'up' : 'down'}>{reward.delta >= 0 ? '+' : ''}{reward.delta}</b><TierBar rating={now} />{was !== tier && <strong className="promo">{t(`tier_${tier.id}`)}</strong>}<span className="coin">+{reward.coins}</span></div>}
      <button className="big" data-primary onClick={() => { if (d.mode === 'ranked') void ctl.seek('ranked'); else ctl.toLobby(); }}><b>{t(d.mode === 'ranked' ? 'findNext' : 'again')}</b></button>
      <div className="links"><button onClick={() => useGame.getState().set({ screen: 'ranking' })}>{t('ranking')}</button><button onClick={() => useGame.getState().set({ screen: 'scout' })}>{t('scout')}</button><button onClick={() => useGame.getState().set({ screen: 'title', duel: null })}>{t('quit')}</button></div>
    </main>
  );
}
