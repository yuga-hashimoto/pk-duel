import { useEffect, useState } from 'react';
import { useGame } from '../app/store';
import { useClub } from '../app/club';
import type { Ranking as Table, Receipt } from '../core/account';
import { tierOf, TIERS } from '../core/rating';
import { Avatar, Shun } from './Avatar';
import { portrait } from './Card';
import { useCtl, useT } from './hooks';
import { NetGate, Panel } from './Menus';
import { TierBadge, TierBar } from './Online';

function Weekly() {
  const ctl = useCtl(), ja = useGame(s=>s.lang==='ja'), [data,setData] = useState<Awaited<ReturnType<typeof ctl.club.weekly>>|null>(null);
  const load = () => void ctl.club.weekly().then(setData,()=>setData(null));
  return <section className="history"><h3>{ja?'週替わりPKチャレンジ':'Weekly PK challenge'}</h3><p>{ja?'無料・貸出選手。5本ずつ、得点＋セーブで競う。同点は同順位。':'Free loan squad, five kicks and five saves. Goals + saves; equal scores share rank.'}</p><button className="line" onClick={()=>void ctl.seek({mode:'weekly'})}>{ja?'挑戦する':'Start challenge'}</button><button className="line" onClick={load}>{ja?'今週の順位を確認':'Weekly leaderboard'}</button>{data && <><p>{ja?'終了':'Ends'} {new Date(data.ends).toLocaleString()} · {ja?'自己ベスト':'Best'} {data.mine??'–'}/10 · #{data.rank??'–'}</p><ol>{data.rows.map((r,i)=><li key={i}>{1+data.rows.filter(x=>x.score>r.score).length}. {r.name} · {r.score}/10</li>)}</ol></>}</section>;
}
function History() {
  const ctl = useCtl(), ja = useGame(s => s.lang === 'ja'), [rows,setRows] = useState<Receipt[] | null>(null), [err,setErr] = useState(false);
  useEffect(()=>{const tick=setInterval(()=>{if(rows) void ctl.club.receipts().then(setRows,()=>setErr(true));},15000); return ()=>clearInterval(tick);},[ctl,rows]);
  const refresh = () => { setErr(false); void ctl.club.receipts().then(setRows, () => setErr(true)); };
  return <section className="history"><button className="line" onClick={refresh}>{ja ? '直近20試合の精算履歴' : 'Recent 20 match receipts'}</button>
    {err && <p role="alert">{ja ? '取得できませんでした' : 'Could not load receipts'}</p>}
    {rows && <ol>{rows.map(r=><li key={r.game}><b>{new Date(r.at).toLocaleString()} · {r.cpu ? 'CPU' : 'PvP'} · {r.venue || (ja?'無料':'Free')}</b><small>{r.state === 'pending' ? (ja?'保留・30分で返却':'Pending; returned after 30 min') : r.state === 'returned' ? (ja?'返却':'Returned') : (ja?'精算済':'Settled')} · {r.reason}</small><small>{ja?'預かり':'Held'} {r.held} / {ja?'勝敗':'Result'} {r.base} / {ja?'連勝':'Streak'} {r.bonus} / {ja?'新人':'Rookie'} {r.rookie} / {ja?'目標':'Goals'} {r.goals} / {ja?'その他':'Other'} {r.other}</small><strong>{ja?'純増減':'Net'} {r.state === 'pending' ? '–' : r.net}</strong><small>{r.game}</small></li>)}</ol>}
  </section>;
}

export function Ranking() {
  const t = useT(), ctl = useCtl(), p = useClub((s) => s.profile), online = useClub((s) => s.net === 'online'), [r, setR] = useState<Table | null>(null), [at, setAt] = useState<string | null>(null), [round, setRound] = useState(0);
  useEffect(() => { let on = true; if (online) ctl.club.ranking().then((x) => { if (on) setR(x); }, () => undefined); return () => { on = false; }; }, [online, ctl, round]);
  const m = r ? Number(r.season.slice(5)) : 1;
  return (
    <Panel wide docked title={t('ranking')} aside={r && <span className="ends">{t('seasonT', { m })}<small>{t('endsIn', { d: Math.max(1, Math.ceil((r.ends - p.now) / 86_400_000)) })}</small></span>}>
      <NetGate>
        <Weekly /><History />
        <section className="standing"><TierBadge rating={p.rating} big /><strong>{r?.mine ? t('rankN', { n: r.mine }) : '–'}<small>{r?.mine ? t('ofPlayers', { n: r.players }) : t('unranked')}</small></strong><p>{t('recordN', { w: p.wins, l: p.losses })}{p.streak > 1 && <em>{t('streakN', { n: p.streak })}</em>}</p><TierBar rating={p.rating} /></section>
        <ul className="prizes">{TIERS.map((x) => <li key={x.id} className={`tier ${x.id}`} data-on={x === tierOf(p.rating)}><i />{t(`tier_${x.id}`)}<small>{x.from}+</small><span className="coin">{x.prize}</span></li>)}</ul>
        {r && (r.rows.length ? <ol className="table">{r.rows.map((x) => <li key={x.rank} data-me={x.me}><b>{x.rank}</b><span className="faces"><img src={portrait(x.ace)} alt="" /><img src={portrait(x.keeper)} alt="" /></span><span className="who"><Avatar avatar={x.avatar} fallback={x.ace} /><span>{x.name}<small>{t('winsN', { n: x.wins })}</small></span>{!x.me && <button aria-label={t('shun')} aria-expanded={at === x.id} onClick={() => setAt(at === x.id ? null : x.id)}>⋯</button>}</span><TierBadge rating={x.rating} />{at === x.id && <Shun target={x.id} onDone={() => setRound((n) => n + 1)} />}</li>)}</ol> : <p className="note">{t('emptyTable')}</p>)}
      </NetGate>
    </Panel>
  );
}

