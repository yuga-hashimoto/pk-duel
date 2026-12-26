import { useEffect, useState } from 'react';
import { useClub } from '../app/club';
import type { Ranking as Table } from '../core/account';
import { tierOf, TIERS } from '../core/rating';
import { Avatar, Shun } from './Avatar';
import { portrait } from './Card';
import { useCtl, useT } from './hooks';
import { NetGate, Panel } from './Menus';
import { TierBadge, TierBar } from './Online';

export function Ranking() {
  const t = useT(), ctl = useCtl(), p = useClub((s) => s.profile), online = useClub((s) => s.net === 'online'), [r, setR] = useState<Table | null>(null), [at, setAt] = useState<string | null>(null), blocked = p.blocked;
  useEffect(() => { let on = true; if (online) ctl.club.ranking().then((x) => { if (on) setR(x); }, () => undefined); return () => { on = false; }; }, [online, ctl, blocked]);
  const m = r ? Number(r.season.slice(5)) : 1;
  return (
    <Panel wide docked title={t('ranking')} aside={r && <span className="ends">{t('seasonT', { m })}<small>{t('endsIn', { d: Math.max(1, Math.ceil((r.ends - p.now) / 86_400_000)) })}</small></span>}>
      <NetGate>
        <section className="standing"><TierBadge rating={p.rating} big /><strong>{r?.mine ? t('rankN', { n: r.mine }) : '–'}<small>{r?.mine ? t('ofPlayers', { n: r.players }) : t('unranked')}</small></strong><p>{t('recordN', { w: p.wins, l: p.losses })}{p.streak > 1 && <em>{t('streakN', { n: p.streak })}</em>}</p><TierBar rating={p.rating} /></section>
        <ul className="prizes">{TIERS.map((x) => <li key={x.id} className={`tier ${x.id}`} data-on={x === tierOf(p.rating)}><i />{t(`tier_${x.id}`)}<small>{x.from}+</small><span className="coin">{x.prize}</span></li>)}</ul>
        {r && (r.rows.length ? <ol className="table">{r.rows.map((x) => <li key={x.rank} data-me={x.me}><b>{x.rank}</b><span className="faces"><img src={portrait(x.ace)} alt="" /><img src={portrait(x.keeper)} alt="" /></span><span className="who"><Avatar avatar={x.avatar} fallback={x.ace} /><span>{x.name}<small>{t('winsN', { n: x.wins })}</small></span>{!x.me && <button aria-label={t('shun')} aria-expanded={at === x.id} onClick={() => setAt(at === x.id ? null : x.id)}>⋯</button>}</span><TierBadge rating={x.rating} />{at === x.id && <Shun target={x.id} />}</li>)}</ol> : <p className="note">{t('emptyTable')}</p>)}
      </NetGate>
    </Panel>
  );
}
