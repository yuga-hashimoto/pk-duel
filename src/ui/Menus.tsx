import type { Dare } from '../core/arrival';
import { isDailyArchiveDay } from '../core/daily';
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Avatar } from './Avatar';
import { useClub } from '../app/club';
import { opponentPage, OPPONENT_PAGE_SIZE, recentRivals } from '../app/rivals';
import { keyForPractice, keyForTour, practiceBest } from '../app/practiceRecord';
import { lastPracticeScenario,scenarioForPractice,rivalPracticeScenario,practiceSetupObjectiveKey,practiceFoot } from '../app/practiceScenario';
import { useGame, type Screen } from '../app/store';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../core/difficulty';
import { SOLO_LENGTHS } from '../core/soloSeries';
import { TARGET_ZONES, type TargetZone } from '../core/targetDrill';
import { affordable, dayOf, REFILL, REWARD, ROAD, STREAK, streakBonus, VENUES, type Drawn, type VenueId } from '../core/economy';
import { RUN_UP_ORDER, TECHNIQUE_ORDER } from '../core/kick';
import { cardOf, GOALIES, kitOf, membersOf, takerProfile, TAKERS, type Card } from '../core/cards';
import type { Difficulty, Technique } from '../core/types';
import { RANDOM_PRACTICE_OPPONENT,type PracticeLength,type PracticeSpeed,type PracticeSetup,type PracticePresets } from '../storage/practiceSetup';
import { PracticePresetPanel,PracticePresetQuickEntry } from './PracticePresetPanel';
import { cardText, type Key } from '../i18n';
import { InstallHint } from './Install';
import { OpponentScout } from './OpponentScout';
import { useCtl, useMenuNav, useServerNow, useT } from './hooks';
import { kickKey, runKey } from './Kicks';
import { TierBadge } from './Online';
import { Gift, toNext, waiting } from './Road';
import { useMoney } from '../app/money';
import { AD } from '../core/shop';
import { useVideo } from './Store';
import { Opening } from './Scout';
import { clock, Fillers } from './Shop';
import { DailyEntry, DailyQuickEntry } from './DailyEntry';
import { TutorialLessons } from './TutorialLessons';
import './home.css';

const go = (screen: Screen) => useGame.getState().set({ screen });
const toSolo = () => go('solo');
const useBack = () => useCallback(() => go('title'), []);

export function Purse() {
  const n = useClub((s) => s.profile.coins), gems = useClub((s) => s.profile.gems), shop = useMoney((s) => s.money.shop), t = useT(), coins = <span className="coin" aria-label={t('coins')}>{n.toLocaleString()}</span>;
  return shop || gems ? <span className="purses"><span className="gem" aria-label={t('gems')}>{gems.toLocaleString()}</span>{coins}</span> : coins;
}
/** Screens that need the server say so instead of showing old numbers. */
export function NetGate({ children }: { children: ReactNode }) {
  const t = useT(), ctl = useCtl(), net = useClub((s) => s.net);
  if (net === 'online') return <>{children}</>;
  return <section className="gate"><h3>{t(net === 'old' ? 'e_old' : net === 'offline' ? 'e_offline' : 'connecting')}</h3>{(net === 'offline'||net==='old') && <>{net==='offline'&&<p>{t('needNet')}</p>}<button className="line" data-primary onClick={() => void ctl.club.connect()}><b>{t('retry')}</b></button></>}</section>;
}

/** Coins for the visit and the end of a season, once. */
function News() {
  const t = useT(), n = useClub((s) => s.news); useEffect(() => { if (!n) return; const x = setTimeout(() => useClub.getState().set({ news: null }), 6000); return () => clearTimeout(x); }, [n]);
  if (!n) return null;
  return <aside className="news" role="status" onClick={() => useClub.getState().set({ news: null })}>{n.season && <p><b>{t('seasonOver', { m: Number(n.season.id.slice(5)), tier: t(`tier_${n.season.tier}`) })}</b><span className="coin">+{(n.season.prize + n.season.left.coins).toLocaleString()}</span></p>}{!!n.season?.left.cards && <p>{t('leftCards', { n: n.season.left.cards })}</p>}{n.visit && <p><b>{t('visitT')}</b><span className="coin">+{n.visit}</span></p>}</aside>;
}
export function Goals() {
  const t = useT(), g = useClub((s) => s.profile.goals); if (!g.length) return null;
  return <section className="goals"><h3>{t('goalsT')}<span className="coin">+{REWARD.goal}</span></h3><ul>{g.map((x) => <li key={x.kind} data-done={x.have >= x.need}><span>{t(`g_${x.kind}`, { n: x.need })}</span><i><u style={{ width: `${(x.have / x.need) * 100}%` }} /></i><b>{x.have}/{x.need}</b></li>)}</ul></section>;
}

/** Three wins in a row bring a card: how far along that is. */
export function Streak({ n }: { n: number }) {
  const t = useT(), into = n % STREAK.card, left = STREAK.card - into;
  return <p className="streak" aria-label={t('streakCard', { n: left, s: STREAK.stars })}><span>{Array.from({ length: STREAK.card }, (_, i) => <i key={i} data-on={i < into} />)}</span>{n > 1 ? <b>{t('streakN', { n })}</b> : <small>{t('streakGift', { n: STREAK.card })}</small>}<em className={`gift r${STREAK.stars}`}>★{STREAK.stars}</em></p>;
}
/** The way to the next gift of the season; opens the whole road. */
function SeasonBar() {
  const t = useT(), p = useClub((s) => s.profile), { at, part } = toNext(p.road.points), next = ROAD[at], ready = waiting(p);
  return <button className="season" onClick={() => go('road')} data-dot={ready ? '' : undefined}><b>{t('passT')}</b><i><u style={{ width: `${part * 100}%` }} /></i><em className="step">{Math.min(at + 1, ROAD.length)}</em><span>{ready ? t('giftsN', { n: ready }) : next ? <Gift step={next} /> : t('roadEnd')}</span></button>;
}

/** The stake, and the one button that matters. Without coins it becomes the quickest way to get some. */
function Stage({ onVenue, quiet }: { onVenue: (id: VenueId) => void; /** a challenge above holds the main button */ quiet: boolean }) {
  const t = useT(), ctl = useCtl(), done = useGame((s) => s.settings.tutorialDone), venue = useGame((s) => s.settings.venue), why = useGame((s) => (s.duel?.phase === 'failed' ? s.duel.why : null)), net = useClub((s) => s.net), p = useClub((s) => s.profile), now = useServerNow();
  const ads = useMoney((s) => s.money.ads), video = useVideo(), best = affordable(p.coins, venue, p.rookie), solo = () => ctl.startMatch({ mode: 'shootout', difficulty: useGame.getState().settings.difficulty, opponent: null });
  const big = (title: string, sub: string | null, f: () => void) => <button className={quiet ? 'big quiet' : 'big'} data-primary={quiet ? undefined : true} onClick={f}><b>{title}</b>{sub && <span>{sub}</span>}</button>;
  if (!done) return big(t('begin'), t('beginD'), () => ctl.startTutorial('first'));
  // What happened to the last match is said even when the line is still down.
  const said = why && <p className="warn" role="alert">{t(`e_${why}` as Key)}</p>;
  if (net === 'offline'||net==='old') return <>{why === 'lost' && said}{big(t('playCpu'), null, solo)}<button className="more" onClick={() => void ctl.club.connect()}>{t('retry')}</button></>;
  // The cached team is already playable: a slow sign-in must not block a local match.
  if (net !== 'online') return <>{why === 'lost' && said}{big(t('playCpu'), null, solo)}</>;
  return (
    <section className="stage">
      {said}
      {best ? big(t('play'), p.rookie > 0 ? t('winN', { n: (best.stake + streakBonus(best.stake, p.streak + 1)).toLocaleString() }) : null, () => p.rookie > 0 ? ctl.play(0) : onVenue(best.id))
        : p.refillAt <= now ? big(t('refillGet', { n: REFILL.coins }), null, () => void ctl.club.refill())
          : ads && p.adsLeft.coins ? big(t('videoCoins', { n: AD.coins.value }), t(video.said ?? 'videoLeft', { n: p.adsLeft.coins }), () => void video.watch('coins'))
          : big(t('playCpu'), p.cpuLeft ? t('cpuEarn', { n: REWARD.cpuMatch, k: p.cpuLeft }) : t('refillIn', { t: clock(p.refillAt - now) }), solo)}
      {p.rookie > 0 && <p className="rookie"><b>{t('rookieT', { n: p.rookie })}</b></p>}
      <Streak n={p.streak} />
    </section>
  );
}

/** The challenge that brought the player here, above everything else on the home screen. */
function DareCard({ dare }: { dare: Dare }) {
  const t = useT(), ctl = useCtl(), today = dayOf(Date.now());
  return <section className="dare-card">
    <button className="big" data-primary onClick={() => ctl.acceptDare()}><b>{t('dareT')}</b><span>{dare.day === today || isDailyArchiveDay(dare.day, today) ? t('dareD', { n: dare.score }) : t('dareOldD')}</span></button>
    <button className="dare-close" aria-label={t('close')} onClick={() => useGame.getState().set({ dare: null })}>×</button>
  </section>;
}

/** The first taker of the team stands on the pitch behind the home screen, where a phone held upright has room for them. */
function useAce(on: boolean): void {
  const ctl = useCtl(), ace = useClub((s) => s.profile.squad.takers[0]!);
  useEffect(()=>{
    if(!on)return;
    const media=matchMedia('(orientation: portrait) and (max-width: 600px)');
    let shown=false;
    const update=()=>{
      if(media.matches===shown)return;
      shown=media.matches;
      ctl.showcase(shown?ace:null);
    };
    update();
    // The title stays mounted when a phone rotates or a tablet is resized.
    if(media.addEventListener)media.addEventListener('change',update);
    else media.addListener?.(update);
    return()=>{
      if(media.removeEventListener)media.removeEventListener('change',update);
      else media.removeListener?.(update);
      if(shown)ctl.showcase(null);
    };
  },[ctl,on,ace]);
}
export function Title() {
  const t = useT(), done = useGame((s) => s.settings.tutorialDone), persistent = useGame((s) => s.persistent), net = useClub((s) => s.net), p = useClub((s) => s.profile), [card, setCard] = useState<Drawn | null>(null), [venue, setVenue] = useState<VenueId | null>(null);
  const dare = useGame((s) => s.dare), ctl = useCtl(), closeVenue = useCallback(() => setVenue(null), []);
  const picking = venue !== null && done && net === 'online' && p.rookie === 0;
  useMenuNav(!card, picking ? closeVenue : undefined); useAce(done && !card && !picking);
  // An expired connection or a reset rookie state must not revive an old selection.
  useEffect(() => { if (venue !== null && !picking) closeVenue(); }, [picking, venue, closeVenue]);
  useEffect(() => {
    if (picking) document.querySelector<HTMLElement>('.venue-picker [aria-pressed=true]:not(:disabled)')?.focus();
  }, [picking]);
  if (card) return <Opening cards={[card]} onDone={() => setCard(null)} />;
  if (picking) {
    const selected = VENUES.find(v => v.id === venue)!;
    const canPlay = p.coins >= selected.stake;
    const confirm = () => {
      const live = useClub.getState();
      if (live.net !== 'online' || live.profile.rookie > 0 || live.profile.coins < selected.stake) return;
      ctl.saveSettings({ venue: selected.id }); closeVenue(); ctl.play(selected.stake);
    };
    return <main className="panel venue-picker" data-menu>
      <header><button className="back" onClick={closeVenue}>{t('back')}</button><h2>{t('play')}</h2><Purse /></header>
      <div className="body">
        <h3>{t('stakeT')}</h3>
        <div className="venues" role="group" aria-label={t('stakeT')}>
          {VENUES.map(v => <button key={v.id} aria-pressed={v.id === venue} disabled={p.coins < v.stake} onClick={() => setVenue(v.id)}>
            <b>{t(`v_${v.id}`)}</b><span className="coin">{v.stake.toLocaleString()}</span>
            <small>{t('winN', { n: (v.stake + streakBonus(v.stake, p.streak + 1)).toLocaleString() })}</small>
          </button>)}
        </div>
      </div>
      <footer><button className="big" data-primary disabled={!canPlay} onClick={confirm}><b>{t('play')}</b><span>{t(`v_${selected.id}`)} · {t('stakeT')} {selected.stake.toLocaleString()}</span></button></footer>
    </main>;
  }
  return (
    <main className={done ? 'title home' : 'title'} data-menu>
      <header><div className="title-name"><h1>{t('appName')}</h1></div><button className="back" onClick={() => go('settings')}>{t('settings')}</button></header>
      {dare && <DareCard dare={dare} />}
      <News />
      {net === 'online' ? <button className="me" onClick={() => go('profile')} title={t('profileT')}><Avatar avatar={p.avatar} fallback={p.squad.takers[0]!} /><b>{p.name}</b><TierBadge rating={p.rating} /><Purse /></button> : net==='old'&&ctl.club.token ? <button className="me" onClick={()=>go('profile')} aria-label={t('profileT')+' · '+t('e_old')}><span>{t('e_old')} · {t('profileT')}</span></button> : <div className="me"><span>{t(net === 'old' ? 'e_old' : net === 'offline' ? 'offlineShort' : 'connecting')}</span></div>}
      <nav>
        <Stage onVenue={setVenue} quiet={!!dare} />
        <div className="home-activities">
          <button className="line solo-line" onClick={toSolo}><b>{t('practice')}</b></button>
          {done && <DailyQuickEntry />}
        </div>
        {net === 'online' && done && <div className="home-rewards"><Fillers onCard={setCard} /><SeasonBar /></div>}
        <InstallHint />
        {!persistent && <p className="warn persistence-warning" role="alert">{t('notSaved')}</p>}
      </nav>
    </main>
  );
}

/** Everything that needs no opponent. */
export function Solo() {
  const t = useT(), ctl = useCtl(), left = useClub((s) => s.profile.cpuLeft), online = useClub((s) => s.net === 'online'), open = (m: 'shootout' | 'shooter' | 'keeper') => { useGame.getState().set({ setupMode: m, opponent: null }); go('setup'); };
  const cup = useGame(s=>s.settings.cup), survivalBest = useGame(s=>s.settings.survivalBest),survivalKeeperBest=useGame(s=>s.settings.survivalKeeperBest), difficulty=useGame(s=>s.settings.difficulty);
  const fkBest=useGame(s=>s.settings.freeKickBest),crossBest=useGame(s=>s.settings.guardedCrossBest),cornerBest=useGame(s=>s.settings.cornerBest);
  const last=useGame(s=>s.settings.practice),started=useGame(s=>s.settings.practiceStarted),lang=useGame(s=>s.lang),squad=useClub(s=>s.profile.squad);
  const repeat=lastPracticeScenario(started,last,squad),rival=repeat?cardOf(last.opponents[last.role]):null,rivalLabel=repeat?.mixedOpponent?t('random'):rival?cardText(lang,rival.profile,'name'):null;
  const modes: [Key, () => void][] = [['shooter', () => open('shooter')], ['keeper', () => open('keeper')], ['drill', () => go('practice')], ['tutorial', () => ctl.startTutorial('full')]];
  const lastObjective=t(practiceSetupObjectiveKey(last));
  const modeGrid=<div className="modes" role="group" aria-label={t('practice')}>{modes.map(([k,f])=><button key={k} onClick={f}><b>{t(k)}</b></button>)}</div>;
  return <Panel title={t('practice')}><button className="big" data-primary onClick={() => open('shootout')}><b>{t('playCpu')}</b>{online && left > 0 && <span>{t('cpuEarn', { n: REWARD.cpuMatch, k: left })}</span>}</button><div className="new-practice-modes">
    <button className="line free-kick-entry" onClick={()=>ctl.startFreeKickPractice()}><b>{t('freeKickT')}</b><span>20–24 m · {t('freeKickChallengeT')}</span>{fkBest!==null&&<small>{t('dailyBest',{n:fkBest})}</small>}</button>
    <button className="line cross-finish-entry" onClick={()=>ctl.startHeaderPractice(true)}><b>{t('crossFinishT')}</b><span>{t('headerChallengeT')}</span>{crossBest!==null&&<small>{t('dailyBest',{n:crossBest})}</small>}</button>
    <button className="line corner-entry" onClick={()=>ctl.startCornerPractice()}><b>{t('cornerT')}</b><span>{t('freeKickChallengeT')}</span>{cornerBest!==null&&<small>{t('dailyBest',{n:cornerBest})}</small>}</button>
  </div>{repeat&&rivalLabel&&<button className="line last-practice" onClick={()=>ctl.startPractice(repeat)}><b>{t('practiceResume')}</b><span>{t(last.role)} · {t(last.difficulty)} · {Math.round(last.speed*100)}%<br/>{rivalLabel} · {lastObjective}{repeat.mixedRunUp?` · ${t('runUpMixed')}`:''}{repeat.limit?` · ${t('kicks')} ${repeat.limit}`:''}</span></button>}{modeGrid}<button className="line header-practice-entry" onClick={()=>ctl.startHeaderPractice()}><b>{t('headerT')}</b><span>{t('headerD')}</span></button><PracticePresetQuickEntry/><button className="line sudden-entry" onClick={()=>ctl.startSuddenDeath()}><b>{t('suddenChallengeT')}</b><span>{t(difficulty)} · {t('suddenChallengeD')}</span></button><button className="line" onClick={()=>ctl.startCup()}><b>{t('cupT')}</b><span>{cup.stage + 1}/3 · 🏅 {cup.medals}</span></button><DailyEntry /><button className="line survival-entry" onClick={()=>ctl.startSurvival()}><b>{t('survivalT')}</b><span>{t('pro')} · {t('survivalD')}<br />{t('weeklyBest',{n:survivalBest})}</span></button><button className="line keeper-survival-entry" onClick={()=>ctl.startSurvival('keeper')}><b>{t('survivalKeeperT')}</b><span>{t('pro')} · {t('survivalKeeperD')}<br />{t('weeklyBest',{n:survivalKeeperBest})}</span></button><TutorialLessons/><button className="more" onClick={() => go('stats')}>{t('stats')}</button></Panel>;
}

/** `docked`: one of the five places, so the way back is always at the bottom of the screen. */
export function Panel({ title, children, foot, split, wide, aside, onBack, docked }: { title: string; children: ReactNode; foot?: ReactNode; split?: boolean; wide?: boolean; aside?: ReactNode; onBack?: () => void; docked?: boolean }) {
  const t = useT(), home = useBack(), back = onBack ?? home; useMenuNav(true, back);
  return <main className={wide ? 'panel wide' : 'panel'} data-menu><header>{!docked && <button className="back" onClick={back}>{t('back')}</button>}<h2>{title}</h2>{aside}</header><div className={split ? 'body split' : 'body'}>{children}</div>{foot && <footer>{foot}</footer>}</main>;
}

export function Choice<V extends string | number>({ label, value, options, onPick, grid }: { grid?: boolean; label: string; value: V; options: readonly (readonly [V, string])[]; onPick: (v: V) => void }) {
  return <div className={grid ? 'choice grid' : 'choice'} role="group" aria-label={label}><span>{label}</span><div>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div></div>;
}

function Difficulties({ value, onPick, mode }: { value: Difficulty; onPick: (d: Difficulty) => void; mode: 'shooter'|'keeper'|'shootout' }) {
  const t = useT(),d=DIFFICULTIES[value],ms=(n:number)=>Math.round(n*1000);
  return <section><h3>{t('difficulty')}</h3><div className="levels">{DIFFICULTY_ORDER.map((k, i) => <button key={k} aria-pressed={k === value} onClick={() => onPick(k)}><i style={{ height: `${28 + i * 18}%` }} />{t(k)}</button>)}</div>
    <div className="difficulty-preview" aria-live="polite">
      {mode!=='keeper'&&<p data-difficulty-role="shooter"><b>{t('shooter')}</b><span>{t('releaseLimit',{n:ms(d.window)})} · {t('difficultyShootD',{r:ms(d.reaction)})}</span></p>}
      {mode!=='shooter'&&<p data-difficulty-role="keeper"><b>{t('keeper')}</b>{t('difficultyKeepD',{l:ms(d.tellLead),s:d.speed.map(n=>Math.round(n*3.6)).join('–')})}</p>}
      <small>{t('difficultyBase')}</small>
    </div>
  </section>;
}

/** The number in `colour`, unless it would be lost on that shirt. */
const light = (hex: string) => [0.299, 0.587, 0.114].reduce((sum, w, i) => sum + w * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);
const ink = (shirt: string, colour: string) => (Math.abs(light(shirt) - light(colour)) > 80 ? colour : light(shirt) > 128 ? '#10151f' : '#ffffff');

/** Everybody who can stand against you: all the cards but those of your own team. */
function useRivals(role: 'shooter' | 'keeper'): readonly Card[] {
  const squad = useClub((s) => s.profile.squad);
  return useMemo(()=>{const mine=new Set(membersOf(squad));return (role==='shooter'?TAKERS:GOALIES).filter(c=>!mine.has(c.id));},[role,squad]);
}

function Opponents({ role, value, onPick, random,difficulty,onPractice }: { role: 'shooter' | 'keeper'; difficulty:Difficulty; value: string | null; onPick: (id: string | null) => void; random: boolean;onPractice?: (card:Card)=>void }) {
  const t = useT(), lang = useGame((s) => s.lang), list = useRivals(role), records=useGame(s=>s.records);
  const [query,setQuery]=useState(''),[limit,setLimit]=useState(OPPONENT_PAGE_SIZE);
  const page=useMemo(()=>opponentPage(list,lang,query,value,limit),[list,lang,query,value,limit]);
  const search=(q:string)=>{setQuery(q);setLimit(OPPONENT_PAGE_SIZE);};
  const human=role==='shooter'?'keeper':'shooter';
  const recent=useMemo(()=>random?recentRivals(list,records,human,difficulty):[],[random,list,records,human,difficulty]);
  return (
    <section><h3>{t('opponent')}</h3>
      {!query.trim()&&recent.length>0&&<section className="recent-rivals" aria-label={`${t('cpu')} · ${t('formLatest')}`}>
        <h4>{t('cpu')} · {t('formLatest')} · {t(difficulty)}</h4>
        <div>{recent.map(r=><button key={r.card.id} data-recent-rival={r.card.id} aria-pressed={value===r.card.id} onClick={()=>onPick(r.card.id)}>
          <b>{cardText(lang,r.card.profile,'name')}</b><small>{t(human==='keeper'?'saves':'goals')} {r.success}/{r.attempts}</small>
        </button>)}</div>
      </section>}
      <div className="opponent-search">
        <input type="search" value={query} aria-label={t('opponentSearch')} placeholder={t('opponentSearch')} onChange={e=>search(e.target.value)} />
        {query&&<button onClick={()=>search('')}>{t('albumReset')}</button>}
      </div>
      <p className="opponent-count" role="status">{t('albumShown',{n:page.shown})} / {page.total}</p>
      {page.total===0&&<p className="note">{t('albumEmpty')}</p>}
      <div className="players">
        {random && <button aria-pressed={value === null} onClick={() => onPick(null)}><b>?</b><span>{t('random')}</span></button>}
        {page.cards.map((c) => { const o = c.profile, k = kitOf(c); return <Fragment key={o.id}><button data-opponent={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}><b style={{ background: k.shirt, color: ink(k.shirt, k.shorts), outlineColor: k.accent }}>{o.number}</b><span>{cardText(lang, o, 'name')}<small>{cardText(lang, o, 'tag')}</small>{page.pinned===o.id&&<small className="opponent-pinned">{t('opponentSelected')}</small>}</span></button>{o.id === value && <OpponentScout card={c} difficulty={difficulty} onPractice={onPractice?()=>onPractice(c):undefined} />}</Fragment>; })}
      </div>
      {page.remaining>0&&<button className="line opponent-more" onClick={()=>setLimit(n=>n+OPPONENT_PAGE_SIZE)}><b>{t('opponentMore',{n:Math.min(page.remaining,OPPONENT_PAGE_SIZE)})}</b></button>}
    </section>
  );
}

export function Setup() {
  const t = useT(), ctl = useCtl(), mode = useGame((s) => s.setupMode), chosen = useGame((s) => s.opponent), difficulty = useGame((s) => s.settings.difficulty), length = useGame(s => s.settings.soloLength);
  // A choice made for the other role, or a card that has joined your team since, counts as no choice.
  const opponent = useRivals(mode === 'keeper' ? 'shooter' : 'keeper').some((c) => c.id === chosen) ? chosen : null;
  const practice=(card:Card)=>{
    const scenario=rivalPracticeScenario(card,difficulty,useClub.getState().profile.squad,'setup');
    if(scenario)ctl.startPractice(scenario);
  };
  return (
    <Panel split title={t(mode)} onBack={toSolo} foot={<button className="big" data-primary onClick={() => ctl.startMatch({ mode, difficulty, opponent })}><b>{t('start')}</b></button>}>
      <section className="setup-options"><Difficulties mode={mode} value={difficulty} onPick={(d) => ctl.saveSettings({ difficulty: d })} />
        {mode !== 'shootout' && <Choice label={t('kicks')} value={length} options={SOLO_LENGTHS.map(n=>[n,String(n)] as const)} onPick={soloLength=>ctl.saveSettings({soloLength})} />}
      </section>
      <Opponents key={mode} difficulty={difficulty} role={mode === 'keeper' ? 'shooter' : 'keeper'} value={opponent} random onPractice={practice} onPick={(id) => useGame.getState().set({ opponent: id })} />
    </Panel>
  );
}

export function Practice() {
  const t = useT(), ctl = useCtl(), saved = useGame((s) => s.settings.practice), presets=useGame(s=>s.settings.practicePresets);
  const [difficulty, setDifficulty] = useState(saved.difficulty);
  const [length,setLength]=useState<PracticeLength>(saved.length);
  const [role, setRole] = useState(saved.role), [scale, setScale] = useState<PracticeSpeed>(saved.speed), [marks, setMarks] = useState(saved.marks), [feints, setFeints] = useState(saved.feints), [kick, setKick] = useState<Technique | 'any'>(saved.technique);
  const [runUp, setRunUp] = useState<PracticeSetup['runUp']>(saved.runUp);
  const [targetZone, setTargetZone] = useState<TargetZone | 'free'|'tour'|'timing'>(saved.targetZone);
  const [keeperObjective,setKeeperObjective]=useState(saved.keeperObjective);
  const [opp, setOpp] = useState(saved.opponents);
  const rivals = { shooter: useRivals('keeper'), keeper: useRivals('shooter') };
  const chosen = (r: 'shooter' | 'keeper') => opp[r]===RANDOM_PRACTICE_OPPONENT?RANDOM_PRACTICE_OPPONENT:(rivals[r].find((c) => c.id === opp[r]) ?? rivals[r][0]!).id;
  const snapshot=():PracticeSetup=>({role,length,speed:scale,marks,feints,technique:kick,runUp,targetZone,keeperObjective,difficulty,opponents:{shooter:chosen('shooter'),keeper:chosen('keeper')}});
  const savePreset=(slot:0|1|2)=>{
    const next:[PracticeSetup|null,PracticeSetup|null,PracticeSetup|null]=[...presets];
    next[slot]=snapshot();ctl.saveSettings({practicePresets:next satisfies PracticePresets});
  };
  const loadPreset=(p:PracticeSetup)=>{
    setRole(p.role);setLength(p.length);setScale(p.speed);setMarks(p.marks);setFeints(p.feints);setKick(p.technique);setRunUp(p.runUp);
    setTargetZone(p.targetZone);setKeeperObjective(p.keeperObjective);setDifficulty(p.difficulty);setOpp(p.opponents);
  };
  const s=scenarioForPractice(snapshot());
  const settings=useGame(s=>s.settings), squad=useClub(s=>s.profile.squad);
  const foot=practiceFoot(role,takerProfile(squad.takers[0]!).foot,settings.foot);
  const recordKey=keyForPractice(s,role==='shooter'?squad.takers[0]!:s.shooter,role==='keeper'?squad.keeper:s.keeper,foot,settings.aid);
  const best=practiceBest(settings.practiceRecords,recordKey),tourBest=practiceBest(settings.practiceRecords,keyForTour(s,squad.takers[0]!,s.keeper,foot,settings.aid));
  const start = () => {
    // Only a drill explicitly started here becomes the next manual practice. Coach and replay drills do not overwrite it.
    ctl.saveSettings({practice:snapshot(),practiceStarted:true});
    ctl.startPractice(s);
  };
  const onOff = [['on', t('on')], ['off', t('off')]] as const;
  return (
    <Panel title={t('drill')} onBack={toSolo} foot={<button className="big" data-primary onClick={start}><b>{t('start')}</b></button>}>
      <PracticePresetPanel presets={presets} save={savePreset} load={loadPreset}/>
      <Choice label={t('role')} value={role} options={[['keeper', t('keeper')], ['shooter', t('shooter')]]} onPick={setRole} />
      {!(role==='shooter'&&targetZone==='tour')&&<Choice label={t('kicks')} value={length} options={[[0,t('practiceUnlimited')],[5,'5'],[10,'10']] as const} onPick={setLength}/>}
      <Choice label={t('gameSpeed')} value={scale} options={[[0.5, '50%'], [0.75, '75%'], [1, '100%']] as const} onPick={setScale} />
      <Choice label={t('marks')} value={marks} options={onOff} onPick={setMarks} /><Choice label={t('feints')} value={feints} options={onOff} onPick={setFeints} />
      {role === 'keeper' && <><Choice label={t('readDrillObjective')} value={keeperObjective} options={[[ 'save',t('saves')],['read',t('readDrillT')],['bait',t('t10')]] as const} onPick={setKeeperObjective} />
        {keeperObjective==='read'&&<p className="note">{t('readDrillD')}</p>}{keeperObjective==='bait'&&<p className="note">{t('baitDrillD')}</p>}<Choice label={t('kicksT')} value={kick} options={[['any', t('anyKick')] as const, ...TECHNIQUE_ORDER.map((k) => [k, t(kickKey(k))] as const)]} onPick={setKick} grid />
        <Choice label={t('runUpT')} value={runUp} options={[['any', t('anyKick')] as const,['mixed',t('runUpMixed')] as const, ...RUN_UP_ORDER.map((r) => [r, t(runKey(r))] as const)]} onPick={setRunUp} grid />
        {runUp !== 'any' && runUp!=='mixed' && <p className="note">{t(`${runKey(runUp)}D` as Key)}</p>}</>}
      {role === 'shooter' && <div className="practice-target-choice">
        <Choice label={t('readDrillObjective')} value={targetZone==='timing'?'timing':'goal'} options={[[ 'goal',t('goals')],['timing',t('releaseReportT')]] as const} onPick={v=>setTargetZone(v==='timing'?'timing':'free')}/>
        {targetZone==='timing'?<p className="note">{t('releaseDrillD')}</p>:<>
          <Choice label={t('targetDrillT')} value={targetZone} options={[[ 'free', t('targetDrillFree')] as const,['tour',t('targetTourT')] as const, ...TARGET_ZONES.map(z=>[z,t(`z${z}`)] as const)]} onPick={setTargetZone} grid />
          {targetZone !== 'free' && <p className="note">{t(targetZone==='tour'?'targetTourD':'targetDrillD')}</p>}
        </>}
      </div>}
      <Difficulties mode={role} value={difficulty} onPick={setDifficulty} />
      {recordKey&&<p className="note practice-personal-best">{t('practicePersonalBest',{n:best})}</p>}
      {tourBest>0&&<p className="note tour-personal-best">{t('tourPersonalBest',{n:tourBest})}</p>}
      <Opponents key={role} difficulty={difficulty} role={role === 'keeper' ? 'shooter' : 'keeper'} value={chosen(role)===RANDOM_PRACTICE_OPPONENT?null:chosen(role)} random onPick={(id) => setOpp({ ...opp, [role]: id??RANDOM_PRACTICE_OPPONENT })} />
    </Panel>
  );
}

