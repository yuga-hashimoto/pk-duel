import {recordsCsv,saveRecordsCsv} from '../app/recordExport';
import { dailyScoreModel,survivalScoreModel,soloScoreModel } from '../app/shareScore';
import { useEffect, useMemo, useState } from 'react';
import { useClub } from '../app/club';
import { useGame } from '../app/store';
import {rivalFocus} from '../app/rivals';
import {rivalPracticeScenario} from '../app/practiceScenario';
import {GOALIES,TAKERS,membersOf} from '../core/cards';
import { CUP, cupFinish } from '../core/cup';
import { dailyDate, DailyArchiveResult } from './DailyEntry';
import { ResultActions } from './ResultActions';
import { PracticeHistory } from './PracticeHistory';
import { FormReport } from './FormReport';
import { KeeperReadForm } from './KeeperReadForm';
import { KeeperFeintForm } from './KeeperFeintForm';
import { ShooterReleaseForm } from './ShooterReleaseForm';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { TECHNIQUE_ORDER } from '../core/kick';
import { REAL } from '../core/realData';
import { soloSeriesGood } from '../core/soloSeries';
import { keeperFocus, shooterFocus, summarize, roleReportStats, type ZoneStat } from '../core/stats';
import type { Difficulty, Role } from '../core/types';
import type { TargetZone } from '../core/targetDrill';
import type { Scenario } from '../app/scenarios';
import { cardText,LANGS, LANGUAGES, type Key } from '../i18n';
import type { Settings } from '../storage/db';
import { Avatar } from './Avatar';
import { useCtl, useMenuNav, useT } from './hooks';
import { Board, Headline, KickRow } from './ResultView';
import { scoreMetric } from './scoreSemantics';
import { useMoney } from '../app/money';
import { LegalLinks } from './Store';
import { KickIcon, kickKey } from './Kicks';
import { Choice, Panel } from './Menus';
import { GraphicsChoice } from './Graphics';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
const ms = (v: number | null) => (v === null ? '–' : `${Math.round(v)}ms`);
const Stat = ({ label, value }: { label: string; value: string | number }) => <div className="stat"><dt>{label}</dt><dd>{value}</dd></div>;

/** Stored zones use the shooter's world coordinates. The keeper faces
 * the opposite direction (the transform is its own inverse). */
const zoneForView=(zone:number,role:Role):TargetZone=>(role==='keeper'?Math.floor(zone/3)*3+2-zone%3:zone) as TargetZone;

/** Goal seen by the active player; colour = success rate, number = successes / attempts. */
function Goal({ zones, label, role,onPractice }: { zones: readonly ZoneStat[]; label: string; role:Role;onPractice?: (zone:TargetZone)=>void }) {
  const t=useT();
  return <figure className="goal"><figcaption>{label}{onPractice&&<small className="goal-practice-caption">{t('practice')} · {t('targetDrillT')}</small>}</figcaption>
    <div>{([3,4,5,0,1,2] as const).map(i=>{
      const world=zoneForView(i,role),z=zones[world]!,r=z.attempts?z.success/z.attempts:0,area=t(`z${i}`),count=`${z.success}/${z.attempts}`;
      const style={background:z.attempts?`rgba(200,255,46,${0.1+r*.75})`:undefined,color:r>.45?'#0a1000':undefined};
      const content=<><b>{z.attempts?pct(r):'–'}</b>{count}</>;
      return onPractice?<button key={i} type="button" data-practice-zone={world} aria-label={`${t('practice')} · ${area} ${count}`} style={style} onClick={()=>onPractice(world)}>{content}<i aria-hidden="true">›</i></button>:<span key={i} aria-label={`${area} ${count}`} style={style}>{content}</span>;
    })}</div></figure>;
}

const placementScenario=(difficulty:Difficulty,targetZone:TargetZone):Scenario=>({
  human:'shooter',view:'shooter',difficulty,shooter:'aoi',keeper:'mizuno',
  patch:{feintRate:0},scale:.75,marks:'keeper',gaze:false,choose:true,targetZone,returnToStats:true,
});

/** Turn the report into an actionable, local practice session. */
function KeeperFocus({difficulty}:{difficulty:Difficulty}) {
  const t = useT(), ctl = useCtl(), records = useGame((s) => s.records);
  const focus = keeperFocus(records, difficulty);
  if (!focus) return null;
  return <button className="line coach-drill" onClick={() => ctl.startPractice({
    human: 'keeper', view: 'keeper', difficulty, shooter: 'aoi', keeper: 'mizuno',
    patch: { feintRate: 0, punish: 0, bait: 0 }, scale: 0.75, marks: 'shooter',
    gaze: false, technique: focus.technique,returnToStats:true,
  })}>
    <b>{t('drill')} · {t(kickKey(focus.technique))}</b>
    <span>{t('weak', { z: t(kickKey(focus.technique)) })} · {t(difficulty)}<br />{t('saves')} {focus.success}/{focus.attempts}</span>
  </button>;
}

/** Convert the weakest recent aim area into an isolated placement exercise. */
function ShooterFocus({difficulty}:{difficulty:Difficulty}) {
  const t = useT(), ctl = useCtl(), records = useGame((s) => s.records);
  const focus = shooterFocus(records, difficulty);
  if (!focus) return null;
  const label = t(`z${focus.zone}`), rate = `${focus.success}/${focus.attempts}`;
  return <button className="line coach-drill" onClick={() => ctl.startPractice(placementScenario(difficulty,focus.zone))}>
    <b>{t('drill')} · {t('targetDrillT')}</b>
    <span>{t('weak', { z: label })} · {t(difficulty)}<br />{t('goals')} {rate}</span>
    <small>{t('targetDrillD')}</small>
  </button>;
}

function RivalCoach({role,difficulty}:{role:Role;difficulty:Difficulty}){
  const t=useT(),ctl=useCtl(),records=useGame(s=>s.records),lang=useGame(s=>s.lang),squad=useClub(s=>s.profile.squad);
  const focus=useMemo(()=>{const mine=new Set(membersOf(squad)),rivals=(role==='keeper'?TAKERS:GOALIES).filter(c=>!mine.has(c.id));return rivalFocus(rivals,records,role,difficulty);},[squad,records,role,difficulty]);
  if(!focus)return null;
  const practice=()=>{const s=rivalPracticeScenario(focus.card,difficulty,useClub.getState().profile.squad,'stats');if(s)ctl.startPractice(s);};
  return <button className="line rival-coach" data-rival={focus.card.id} onClick={practice}>
    <b>{t('scoutPractice')}</b><span>{t('weak',{z:cardText(lang,focus.card.profile,'name')})} · {t(difficulty)}<br/>{t(role==='keeper'?'saves':'goals')} {focus.success}/{focus.attempts}</span>
    <small>{t('rivalCoachScope')}{role==='keeper'&&<> · {t('formScope')}</>}</small>
  </button>;
}

/** Saves are measured against shots on target; misses and posts are no-goal
 * kicks, not saves. Keep both denominators visible, without changing old records. */
function KeeperOutcomeReport({outcomes}:{outcomes:{saves:number;goals:number;offTarget:number}}){
  const t=useT(),{saves,goals,offTarget}=outcomes,onTarget=saves+goals,total=onTarget+offTarget,noGoal=saves+offTarget;
  const ratio=(success:number,attempts:number)=>`${pct(attempts?success/attempts:null)} · ${success}/${attempts}`;
  return <section className="keeper-outcome-report">
    <div data-keeper-stat="on-target"><b>{t('saves')} · {t('rate')}</b><strong>{ratio(saves,onTarget)}</strong><small>{t('formScope')}</small></div>
    <div data-keeper-stat="no-goal"><b>{t('noGoalKicks')}</b><strong>{ratio(noGoal,total)}</strong><small>{t('kicks')} {total}</small></div>
  </section>;
}

function RoleReport({ role }: { role: Role }) {
  const t = useT(), ctl=useCtl(), preferred=useGame(s=>s.settings.difficulty), all = useGame((s) => s.records);
  const [scope,setScope]=useState<Difficulty|'all'>('all'),difficulty=scope==='all'?preferred:scope;
  const {summary:s,zones:z,strengths:best,recent:last,techniques:byKick,streak,byDifficulty,reactionSamples,keeperOutcomes}=useMemo(()=>roleReportStats(all,role,scope==='all'?undefined:scope),[all,role,scope]);
  if (!s.kicks&&!Object.values(byDifficulty).some(row=>row.kicks)) return <p className="note">{t('noData')}</p>;
  return (
    <>
      <div className="stats-difficulty-scope" role="group" aria-label={`${t('stats')} · ${t('difficulty')}`}>
        <h3>{t('stats')} · {t('difficulty')}</h3>
        <div>{(['all',...DIFFICULTY_ORDER] as const).map(d=><button key={d} data-scope={d} aria-pressed={scope===d} onClick={()=>setScope(d)}>{t(d==='all'?'skipAll':d)}</button>)}</div>
      </div>
      {!s.kicks?<p className="note">{t('noData')}</p>:<>
      <dl className="stats"><Stat label={t('rate')} value={pct(s.rate)} /><Stat label={t('kicks')} value={s.kicks} /><Stat label={t('avgReaction')} value={ms(s.reactionMs)} /><Stat label={t('bestReaction')} value={ms(s.bestReactionMs)} />{role === 'shooter' && <Stat label={t('avgTiming')} value={ms(s.leadMs)} />}<Stat label={t('best')} value={streak} /></dl>
      {keeperOutcomes&&<KeeperOutcomeReport outcomes={keeperOutcomes} />}
      <RivalCoach role={role} difficulty={difficulty}/>
      {role === 'keeper' && <KeeperFocus difficulty={difficulty}/>}
      <Goal zones={z} role={role} label={t(role === 'shooter' ? 'zonesShoot' : 'zonesKeep')} onPractice={role==='shooter'?zone=>ctl.startPractice(placementScenario(difficulty,zone)):undefined} />
      {role==='keeper'&&<p className="note analysis-scope">{t('formScope')}</p>}
      {best.best !== null && best.worst !== null ? <p className="verdict"><span>{t('strong', { z: t(`z${zoneForView(best.best,role)}` as Key) })}</span><span>{t('weak', { z: t(`z${zoneForView(best.worst,role)}` as Key) })}</span></p> : <p className="note">{t('needMore')}</p>}
      {role === 'shooter' && <ShooterFocus difficulty={difficulty}/>}
      <p className="pro">{t(role === 'shooter' ? 'proShoot' : 'proKeep', { n: Math.round((role === 'shooter' ? REAL.goal : REAL.saved) * 100) })} <small>{t('source')}</small></p>
      {Object.keys(byKick).length > 0 && <><h3>{t(role === 'shooter' ? 'byKick' : 'byKickFaced')}</h3><ul className="bars kinds">{TECHNIQUE_ORDER.flatMap((k) => { const x = byKick[k]; return x ? [<li key={k}><span><KickIcon kind={k} />{t(kickKey(k))}</span><i><u style={{ width: `${(x.success / x.attempts) * 100}%` }} /></i><b>{x.success}/{x.attempts}</b></li>] : []; })}</ul></>}
      <h3>{t('recent')}</h3><div className="recent" role="list" aria-label={t('recent')}>{last.map((k, i) => <i key={i} role="listitem" aria-label={`${t('recent')}: ${t(k.outcome)}`} data-k={k.success ? 'in' : 'out'} />)}</div>
      </>}
      <h3>{t('byDifficulty')}</h3><ul className="bars difficulty-report">{DIFFICULTY_ORDER.map((d) => { const x = byDifficulty[d]; return <li key={d} data-difficulty={d}><span>{t(d)}</span><i aria-hidden="true"><u style={{ width: `${(x.rate ?? 0) * 100}%` }} /></i><b>{pct(x.rate)}</b>
        <small className="difficulty-detail"><span>{t(role==='keeper'?'saves':'goals')} {x.success}/{x.kicks}</span><span data-reaction-samples={reactionSamples[d]}>{t('avgReaction')} {ms(x.reactionMs)} ({t('kicks')} {reactionSamples[d]})</span></small>
      </li>; })}</ul>
    </>
  );
}

export function Stats() {
  const t = useT(), ctl = useCtl(), n = useGame((s) => s.records.length), role=useGame(s=>s.statsRole), [sure, setSure] = useState(false),[exportFailed,setExportFailed]=useState(false),[clearing,setClearing]=useState(false),[clearFailed,setClearFailed]=useState(false);
  const clearRecords=async()=>{
    if(clearing)return;
    setClearFailed(false);
    if(!sure){setSure(true);return;}
    setSure(false);setClearing(true);
    try{if(!await ctl.clearRecords())setClearFailed(true);}
    catch{setClearFailed(true);}
    finally{setClearing(false);}
  };
  const exportRecords=async()=>{
    setExportFailed(false);
    try{if(!await saveRecordsCsv(recordsCsv(useGame.getState().records)))setExportFailed(true);}
    catch{setExportFailed(true);}
  };
  return (
    <Panel title={t('stats')}>
      <div className="tabs">{(['shooter', 'keeper'] as const).map((k) => <button key={k} aria-pressed={k === role} onClick={() => useGame.getState().set({statsRole:k})}>{t(k)}</button>)}</div>
      <PracticeHistory role={role} key={`training-${role}`} />
      <FormReport role={role} key={role} onTry={difficulty=>ctl.startMatch({mode:role,difficulty,opponent:null,soloLength:5})} />
      {role==='keeper'?<><KeeperReadForm/><KeeperFeintForm/></>:<ShooterReleaseForm/>}
      <RoleReport role={role} />
      {n>0&&<button className="line records-export" onClick={()=>void exportRecords()}><b>{t('statsExport')}</b></button>}
      {exportFailed&&<p className="warn" role="alert">{t('statsExportFailed')}</p>}
      {n > 0 && <p className="erase"><button disabled={clearing} onClick={()=>void clearRecords()}>{t('clear')}</button>{sure && <span>{t('clearSure')}</span>}</p>}
      {clearFailed&&<p className="warn clear-failed" role="alert">{t('clearFailed')}</p>}
    </Panel>
  );
}

export function Result() {
  const t = useT(), ctl = useCtl(), r = useGame((s) => s.result), me = useClub((s) => s.profile); useMenuNav(true);
  const persistent=useGame(s=>s.persistent);
  const medals = useGame((s) => s.settings.cup.medals), dailyStreak=useGame(s=>s.settings.dailyStreak);
  const dailyShare=useMemo(()=>r?.daily&&!r.daily.archive&&(r.mode==='shooter'||r.mode==='keeper')?dailyScoreModel(r.you,dailyDate(r.daily.day),t('dailyChallenge'),t(r.mode),t(scoreMetric(r.mode,true))):null,[r,t]);
  const survivalShare=useMemo(()=>r?.survival&&(r.mode==='shooter'||r.mode==='keeper')?survivalScoreModel(r.you,t(r.mode==='keeper'?'survivalKeeperT':'survivalT'),t(r.mode),t(scoreMetric(r.mode,true)),t('pro'),t('kicks')):null,[r,t]);
  const soloShare=useMemo(()=>{
    if(!r||r.won!==null||r.daily||r.survival||r.suddenOnly||r.cupStage!==undefined||(r.mode!=='shooter'&&r.mode!=='keeper'))return null;
    const difficulty=r.kicks[0]?.difficulty;
    if(!difficulty||r.kicks.length!==r.you.length||r.kicks.some((k,i)=>k.mode!==r.mode||k.role!==r.mode||k.difficulty!==difficulty||k.success!==r.you[i]))return null;
    return soloScoreModel(r.you,t(r.mode),t(scoreMetric(r.mode,false)),t(difficulty));
  },[r,t]);
  if (!r) return null;
  const cup = cupFinish(r.cupStage, r.won);
  const metric = scoreMetric(r.mode, !!r.daily||!!r.survival);
  const nextRole=ctl.nextSoloRole;
  const action = cup === 'champion' ? 'cupNew' : cup === 'advance' ? 'cupNext' : 'again';
  const n = (k: readonly boolean[]) => k.filter(Boolean).length, s = summarize(r.kicks), good = r.won ?? soloSeriesGood(r.you);
  const keeperKicks=r.kicks.filter(k=>k.role==='keeper'),actualSaves=keeperKicks.filter(k=>k.outcome==='saved').length,noGoals=keeperKicks.filter(k=>k.outcome!=='goal').length;
  return (
    <main className={`final ${good ? 'good' : r.won === null ? 'none' : 'bad'}`} data-menu>
      <div className="res-scroll">
        <div className="res-top">
          {r.survival && <p className="res-stage">{t(r.mode==='keeper'?'survivalKeeperT':'survivalT')} · {t('pro')}</p>}
          {r.suddenOnly && <p className="res-stage">{t('suddenChallengeT')}</p>}
          {r.daily && <p className="res-stage">{t(r.daily.archive?'dailyArchive':'dailyChallenge')} · {dailyDate(r.daily.day)}</p>}
          {r.cupStage !== undefined && <p className="res-stage">{t('cupT')} · {r.cupStage + 1}/{CUP.length}</p>}
          <Headline text={cup === 'champion' ? t('cupWon') : r.won === null ? t('finished') : r.won ? 'WIN' : 'LOSE'} />
          {r.won === null ? <div className="res-solo"><p className="tally"><b data-lead>{n(r.you)}</b><i>/</i><b>{r.you.length}</b></p><p className="res-score-unit">{t(metric)}</p><KickRow kicks={r.you} metric={metric} />{r.rematchPrevious!==undefined&&<p className="res-rematch-comparison">{t('rematchPrevious',{n:r.rematchPrevious,m:r.you.length})} → {n(r.you)}/{r.you.length}</p>}</div>
            : <Board sides={[{ name: t('you'), face: <Avatar avatar={me.avatar} fallback={me.squad.takers[0]!} />, kicks: r.you }, { name: t('cpu'), face: <span className="res-cpu" aria-hidden>{t('cpu')}</span>, kicks: r.cpu }]} />}
        </div>
        <div className="res-mid">
          {!persistent&&<p className="warn persistence-warning" role="alert">{t('notSaved')}</p>}
          {r.survival && <p className="res-medal survival-best">{r.survival.newBest && <>{t('survivalNewBest')} · </>}{t('weeklyBest',{n:r.survival.best})}</p>}
          {r.daily?.archive&&<DailyArchiveResult day={r.daily.day}/>}
          {r.daily&&!r.daily.archive && <p className="res-medal">{t('dailyBest', {n:r.daily.best})}{dailyStreak.day===r.daily.day&&<span className="daily-result-streak"> · {t('dailyStreakNow',{n:dailyStreak.current})}</span>}</p>}
          {cup === 'champion' && <p className="res-medal">🏅 +1 · {t('medalsTotal', { n: medals })}</p>}
          <div className="res-card">
            {r.mode==='shootout'?(['shooter','keeper'] as const).map(role=>{
              const own=summarize(r.kicks,{role}),count=role==='shooter'?own.success:actualSaves;
              return <section className="res-role-summary" data-match-role={role} key={role}>
                <h3>{t(role)}</h3>
                <dl className="stats">
                  <Stat label={t(role==='shooter'?'goals':'saves')} value={`${count}/${own.kicks}`}/>
                  {role==='keeper'&&<Stat label={t('noGoalKicks')} value={`${noGoals}/${own.kicks}`}/>}
                  <Stat label={t('avgReaction')} value={ms(own.reactionMs)}/>
                  {role==='shooter'&&<Stat label={t('avgTiming')} value={ms(own.leadMs)}/>}
                </dl>
              </section>;
            }):<dl className="stats">
              {r.mode !== 'keeper' && <Stat label={t('goals')} value={r.kicks.filter((k) => k.role === 'shooter' && k.success).length} />}{r.mode !== 'shooter' && <Stat label={t('saves')} value={actualSaves} />}
              {r.mode==='keeper'&&metric==='saves'&&<Stat label={t('noGoalKicks')} value={`${noGoals}/${keeperKicks.length}`}/>} 
              <Stat label={t('avgReaction')} value={ms(s.reactionMs)} />{r.mode !== 'keeper' && <Stat label={t('avgTiming')} value={ms(s.leadMs)} />}
            </dl>}
          </div>
          {ctl.canRematchSolo&&<button className="line res-rematch" onClick={()=>ctl.rematchSolo()}><b>{t('rematchSame')}</b></button>}
          <ResultActions kicks={r.kicks} daily={dailyShare} survival={survivalShare} solo={soloShare} score={r.won === null ? undefined : { you: r.you, them: r.cpu, cpu: true }} />
        </div>
      </div>
      <footer className="res-foot">
        <button className="big" data-primary onClick={() => ctl.restart()}><b>{t(action)}</b></button>
        <div className="res-alt">{nextRole&&<button className="res-switch" onClick={()=>ctl.switchSoloRole()}>{t('switchSoloRole',{role:t(nextRole)})}</button>}<button onClick={() => ctl.leaveCpuResult('stats')}>{t('stats')}</button><button onClick={() => ctl.leaveCpuResult('title')}>{t('quit')}</button></div>
      </footer>
    </main>
  );
}

/** Where the law asks for it, the answer about ads can be changed here. */
function AdChoices() {
  const t = useT(), money = useMoney((s) => s.money), [needed, setNeeded] = useState(false);
  useEffect(() => { let on = true; if (money.ads) void money.privacyNeeded().then((x) => { if (on) setNeeded(x); }); return () => { on = false; }; }, [money]);
  return needed ? <button className="line" onClick={() => void money.privacy()}><b>{t('adChoices')}</b></button> : null;
}

/** Every language under its own name, folded away until it is wanted. */
function Languages({ value, onPick }: { value: Settings['language']; onPick: (v: Settings['language']) => void }) {
  const t = useT(), [open, setOpen] = useState(false);
  const name = (v: Settings['language']) => (v === 'auto' ? t('auto') : LANGUAGES[v]);
  return (
    <div className="choice grid langs" role="group" aria-label={t('language')}><span>{t('language')}</span>
      <button className="current" aria-expanded={open} onClick={() => setOpen(!open)}>{name(value)} {open ? '▴' : '▾'}</button>
      {open && <div>{(['auto', ...LANGS] as const).map((v) => <button key={v} lang={v === 'auto' ? undefined : v} aria-pressed={v === value} onClick={() => { setOpen(false); onPick(v); }}>{name(v)}</button>)}</div>}
    </div>
  );
}

export function SettingsScreen() {
  const persistent=useGame(s=>s.persistent);
  const t = useT(), ctl = useCtl(), s = useGame((x) => x.settings), save = ctl.saveSettings.bind(ctl);
  const onOff = [['on', t('on')], ['off', t('off')]] as const, flag = (k: 'haptics') => <Choice label={t(k)} value={s[k] ? 'on' : 'off'} options={onOff} onPick={(v) => save({ [k]: v === 'on' })} />;
  const slide = (k: 'master' | 'crowd' | 'sfx' | 'sensitivity', lo: number, hi: number) => <label className="slide"><span>{t(k)}</span><input type="range" min={lo} max={hi} step={0.05} value={s[k]} onChange={(e) => save({ [k]: Number(e.target.value) })} /><b>{Math.round(s[k] * 100)}</b></label>;
  return (
    <Panel title={t('settings')}>
      {!persistent&&<p className="warn persistence-warning" role="alert">{t('notSaved')}</p>}
      <Languages value={s.language} onPick={(language) => save({ language })} />
      {slide('master', 0, 1)}{slide('crowd', 0, 1)}{slide('sfx', 0, 1)}
      <GraphicsChoice />
      <Choice label={t('ambience')} value={s.ambience} options={[['auto', t('auto')], ['day', t('day')], ['dusk', t('dusk')], ['night', t('night')], ['rain', t('rain')]]} onPick={(ambience) => save({ ambience })} />
      {s.cup.best > 0 && <><Choice label={t('lookBall')} value={s.ballStyle} options={[['classic', t('ball_classic')], ['ocean', t('ball_ocean')], ['sunset', t('ball_sunset')]]} onPick={(ballStyle) => save({ ballStyle })} />
        <Choice label={t('lookKit')} value={s.kitStyle} options={[['original', t('kit_original')], ['ice', t('kit_ice')], ['ember', t('kit_ember')]]} onPick={(kitStyle) => save({ kitStyle })} /></>}
      <Choice label={t('foot')} value={s.foot} options={[['right', t('right')], ['left', t('left')]]} onPick={(foot) => save({ foot })} />
      {slide('sensitivity', 0.5, 2)}
      <Choice label={t('aid')} value={s.aid} options={[['auto', t('auto')], ...onOff]} onPick={(aid) => save({ aid })} />
      <Choice label={t('replays')} value={s.replay} options={[['all', t('all')], ['highlights', t('highlights')], ['off', t('off')]]} onPick={(replay) => save({ replay })} />
      {flag('haptics')}<Choice label={t('shake')} value={s.shake === 'auto' ? 'auto' : s.shake ? 'on' : 'off'} options={[['auto', t('auto')], ...onOff]} onPick={(v) => save({ shake: v === 'auto' ? 'auto' : v === 'on' })} />
      {s.shake === 'auto' && <p className="note">{t('shakeAutoD')}</p>}
      <button className="line" onClick={() => useGame.getState().set({ screen: 'profile' })}><b>{t('profileT')}</b></button>
      <AdChoices />
      <LegalLinks />
    </Panel>
  );
}

