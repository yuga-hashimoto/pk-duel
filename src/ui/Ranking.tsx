import { useEffect, useState } from 'react';
import { useGame } from '../app/store';
import { useClub } from '../app/club';
import type { Ranking as Table, Receipt, AiCandidate } from '../core/account';
import { tierOf, TIERS } from '../core/rating';
import { Avatar, Shun } from './Avatar';
import { table, type Key } from '../i18n';
import { portrait } from './Card';
import { useCtl, useT } from './hooks';
import { NetGate, Panel } from './Menus';
import { TierBadge, TierBar } from './Online';
import './ranking.css';

function History() {
  const t = useT(), ctl = useCtl(), lang = useGame(s => s.lang), [rows,setRows] = useState<Receipt[] | null>(null), [err,setErr] = useState(false);
  useEffect(()=>{const tick=setInterval(()=>{if(rows) void ctl.club.receipts().then(next=>{setRows(next);setErr(false);},()=>setErr(true));},15000); return ()=>clearInterval(tick);},[ctl,rows]);
  const refresh = () => { setErr(false); void ctl.club.receipts().then(setRows, () => setErr(true)); };
  const why = (r: Receipt): string => {
    const [result, how] = r.reason.split(':');
    if (how) return result === 'win' ? (how === 'left' ? t('leftWin') : t('won')) : how === 'left' ? t('leftLose') : t('lost');
    const key = `why_${r.reason}`;
    return key in table ? t(key as Key) : r.reason;
  };
  return <section className="history"><button className="line" onClick={refresh}>{t('receiptsT')}</button>
    {err && <p role="alert">{t('receiptsFail')}</p>}
    {rows && <ol>{rows.map(r=><li key={r.game}><b>{new Date(r.at).toLocaleString(lang)} · {r.cpu ? 'AI' : 'PvP'} · {r.venue || t('free')}</b><small>{t(`st_${r.state}`)}{r.reason && ` · ${why(r)}`}</small><small>{t('r_held',{n:r.held})} / {t('r_base',{n:r.base})} / {t('r_bonus',{n:r.bonus})} / {t('r_rookie',{n:r.rookie})} / {t('r_goals',{n:r.goals})} / {t('r_other',{n:r.other})}</small><strong>{t('r_net',{n:r.state === 'pending' ? '–' : r.net})}</strong><small>{r.game}</small></li>)}</ol>}
  </section>;
}

const PAGE=30;
/** Starting ratings are opponent previews, never leaderboard positions or wins. */
function AiCandidates({teams}:{teams:readonly AiCandidate[]}){
  const t=useT(),[limit,setLimit]=useState(PAGE);
  if(!teams.length)return null;
  return <details className="ranking-ai-candidates"><summary>{t('aiCandidates',{n:teams.length})}</summary>
    <div className="ai-candidate-content"><p className="note">{t('unranked')}</p><ul className="ai-candidate-list">{teams.slice(0,limit).map(x=><li key={x.id} data-ai-candidate><Avatar avatar={x.avatar} fallback={x.ace}/><span>{x.name}<small>{t('aiInitialRating')}</small></span><TierBadge rating={x.rating}/></li>)}</ul>
    {teams.length>limit&&<button className="line ai-candidate-more" onClick={()=>setLimit(n=>n+PAGE)}>{t('opponentMore',{n:Math.min(PAGE,teams.length-limit)})}</button>}</div></details>;
}

interface RankingAnswer {id:string;round:number;data:Table|null;error:boolean}
export function Ranking() {
  const t=useT(),ctl=useCtl(),p=useClub(s=>s.profile),online=useClub(s=>s.net==='online');
  const [answer,setAnswer]=useState<RankingAnswer|null>(null),[at,setAt]=useState<string|null>(null),[round,setRound]=useState(0),[limit,setLimit]=useState(PAGE);
  useEffect(()=>{
    let on=true;
    if(online)ctl.club.ranking().then(data=>{if(on)setAnswer({id:p.id,round,data,error:false});},()=>{if(on)setAnswer(prev=>({id:p.id,round,data:prev?.id===p.id?prev.data:null,error:true}));});
    return()=>{on=false;};
  },[online,ctl,round,p.id]);
  const current=answer?.id===p.id?answer:null,r=current?.data??null,waiting=current?.round!==round,failed=!waiting&&!!current?.error;
  const m=r?Number(r.season.slice(5)):1,visible=r?.rows.slice(0,limit)??[];
  const own=r?.rows.find(x=>x.me),pinned=own&&!visible.some(x=>x.id===own.id)?own:null;
  const remaining=Math.max(0,(r?.rows.length??0)-visible.length-(pinned?1:0));
  const row=(x:Table['rows'][number])=><li key={x.id} data-me={x.me} data-cpu={!!x.cpu}><b>{x.rank}</b><span className="faces"><img src={portrait(x.ace)} alt="" loading="lazy"/><img src={portrait(x.keeper)} alt="" loading="lazy"/></span><span className="who"><Avatar avatar={x.avatar} fallback={x.ace} /><span>{x.name}<small>{x.cpu&&<span className="ranking-ai">AI · </span>}{x.cpu&&x.losses!==undefined?t('recordN',{w:x.wins,l:x.losses}):t('winsN',{n:x.wins})}</small></span>{!x.me&&!x.cpu&&<button aria-label={t('shun')} aria-expanded={at===x.id} onClick={()=>setAt(at===x.id?null:x.id)}>⋯</button>}</span><TierBadge rating={x.rating}/>{at===x.id&&!x.cpu&&<Shun target={x.id} onDone={()=>setRound(n=>n+1)}/>}</li>;
  return (
    <Panel wide docked title={t('ranking')} aside={r&&<span className="ends">{t('seasonT',{m})}<small>{t('endsIn',{d:Math.max(1,Math.ceil((r.ends-p.now)/86_400_000))})}</small></span>}>
      <NetGate>
        <section className="standing"><TierBadge rating={p.rating} big/><strong>{r?.mine?t('rankN',{n:r.mine}):'–'}<small>{r?.mine?t('ofPlayers',{n:r.players}):r?t('unranked'):t(failed?'netError':'connecting')}{!!r?.cpuTeams&&<> · AI {r.cpuTeams}</>}</small></strong><p>{t('recordN',{w:p.wins,l:p.losses})}{p.streak>1&&<em>{t('streakN',{n:p.streak})}</em>}</p><TierBar rating={p.rating}/></section>
        <ul className="prizes">{TIERS.map(x=><li key={x.id} className={`tier ${x.id}`} data-on={x===tierOf(p.rating)}><i/>{t(`tier_${x.id}`)}<small>{x.from}+</small><span className="coin">{x.prize}</span></li>)}</ul>
        <div className="ranking-status">{waiting&&<p role="status">{t('connecting')}</p>}{failed&&<><p role="alert">{t('netError')}</p><button className="line" onClick={()=>setRound(n=>n+1)}>{t('bootRetry')}</button></>}</div>
        {r&&(r.rows.length?<><ol className="table">{visible.map(row)}{pinned&&row(pinned)}</ol>{remaining>0&&<button className="line ranking-more" onClick={()=>setLimit(n=>n+PAGE)}>{t('opponentMore',{n:Math.min(PAGE,remaining)})}</button>}</>:<p className="note">{t('emptyTable')}</p>)}
        {r?.unrankedAi&&<AiCandidates teams={r.unrankedAi}/>}
        <History/>
      </NetGate>
    </Panel>
  );
}
