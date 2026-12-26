import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Avatar } from './Avatar';
import { useClub } from '../app/club';
import type { Scenario } from '../app/scenarios';
import { useGame, type Screen } from '../app/store';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { affordable, POINTS, REFILL, REWARD, ROAD, ROOKIE, stepsAt, STREAK, streakBonus, VENUES, type Drawn } from '../core/economy';
import { TECHNIQUE_ORDER } from '../core/kick';
import { clubOf, KEEPERS, SHOOTERS } from '../core/roster';
import type { Difficulty, Technique } from '../core/types';
import { cardText, type Key } from '../i18n';
import { InstallHint } from './Install';
import { useCtl, useMenuNav, useServerNow, useT } from './hooks';
import { kickKey } from './Kicks';
import { TierBadge } from './Online';
import { Gift, monthOf, waiting } from './Road';
import { useMoney } from '../app/money';
import { AD } from '../core/shop';
import { useVideo } from './Store';
import { Opening } from './Scout';
import { clock, Fillers } from './Shop';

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
  return <section className="gate"><h3>{t(net === 'offline' ? 'e_offline' : 'connecting')}</h3>{net === 'offline' && <><p>{t('needNet')}</p><button className="line" data-primary onClick={() => void ctl.club.connect()}><b>{t('retry')}</b></button></>}</section>;
}

/** Coins for the visit and the end of a season, once. */
function News() {
  const t = useT(), n = useClub((s) => s.news); useEffect(() => { if (!n) return; const x = setTimeout(() => useClub.getState().set({ news: null }), 6000); return () => clearTimeout(x); }, [n]);
  if (!n) return null;
  return <aside className="news" role="status" onClick={() => useClub.getState().set({ news: null })}>{n.season && <p><b>{t('seasonOver', { m: Number(n.season.id.slice(5)), tier: t(`tier_${n.season.tier}`) })}</b><span className="coin">+{(n.season.prize + n.season.left.coins).toLocaleString()}</span></p>}{!!n.season?.left.cards && <p>{t('leftCards', { n: n.season.left.cards })}</p>}{n.visit && <p><b>{t('visitT')}</b><span className="coin">+{n.visit}</span></p>}</aside>;
}
export function Goals() {
  const t = useT(), g = useClub((s) => s.profile.goals); if (!g.length) return null;
  return <section className="goals"><h3>{t('goalsT')}<small>{t('goalsD', { c: REWARD.goal, p: POINTS.goal })}</small></h3><ul>{g.map((x) => <li key={x.kind} data-done={x.have >= x.need}><span>{t(`g_${x.kind}`, { n: x.need })}</span><i><u style={{ width: `${(x.have / x.need) * 100}%` }} /></i><b>{x.have}/{x.need}</b></li>)}</ul></section>;
}

/** Three wins in a row bring a card: how far along that is. */
export function Streak({ n }: { n: number }) {
  const t = useT(), into = n % STREAK.card, left = STREAK.card - into;
  return <p className="streak"><span>{Array.from({ length: STREAK.card }, (_, i) => <i key={i} data-on={i < into} />)}</span>{n > 1 && <b>{t('streakN', { n })}</b>}<small>{t('streakCard', { n: left, s: STREAK.stars })}</small></p>;
}
/** The way to the next gift of the season; opens the whole road. */
function SeasonBar() {
  const t = useT(), p = useClub((s) => s.profile), { points } = p.road, now = useServerNow(), at = stepsAt(points), next = ROAD[at], from = ROAD[at - 1]?.at ?? 0, ready = waiting(p);
  return <button className="season" onClick={() => go('road')} data-dot={ready ? '' : undefined}><b>{t('seasonT', { m: monthOf(now) })}</b><i><u style={{ width: `${next ? ((points - from) / (next.at - from)) * 100 : 100}%` }} /></i><span>{ready ? t('giftsN', { n: ready }) : next ? <Gift step={next} /> : t('roadEnd')}</span></button>;
}

/** The stake, and the one button that matters. Without coins it becomes the quickest way to get some. */
function Stage() {
  const t = useT(), ctl = useCtl(), done = useGame((s) => s.settings.tutorialDone), venue = useGame((s) => s.settings.venue), why = useGame((s) => (s.duel?.phase === 'failed' ? s.duel.why : null)), net = useClub((s) => s.net), p = useClub((s) => s.profile), now = useServerNow();
  const ads = useMoney((s) => s.money.ads), video = useVideo(), best = affordable(p.coins, venue, p.rookie), solo = () => ctl.startMatch({ mode: 'shootout', difficulty: useGame.getState().settings.difficulty, opponent: null });
  const big = (title: string, sub: string, f: () => void) => <button className="big" data-primary onClick={f}><b>{title}</b><span>{sub}</span></button>;
  if (!done) return big(t('begin'), t('beginD'), () => ctl.startTutorial('first'));
  if (net === 'offline') return <>{big(t('playCpu'), t('offlineD'), solo)}<button className="more" onClick={() => void ctl.club.connect()}>{t('retry')}</button></>;
  if (net !== 'online') return <button className="big" data-primary disabled><b>{t('play')}</b><span>{t('connecting')}</span></button>;
  return (
    <section className="stage">
      {why && <p className="warn" role="alert">{t(`e_${why}` as Key)}</p>}
      {p.rookie > 0 ? <p className="rookie"><b>{t('rookieT', { n: p.rookie })}</b><span>{t('rookieD', { c: ROOKIE.goal })}</span></p> : <div className="venues" role="group" aria-label={t('stakeT')}>{VENUES.map((v) => <button key={v.id} aria-pressed={v === best} disabled={p.coins < v.stake} onClick={() => ctl.saveSettings({ venue: v.id })}><small>{t(`v_${v.id}`)}</small><span className="coin">{v.stake.toLocaleString()}</span></button>)}</div>}
      {best ? big(t('play'), t('winN', { n: (best.stake + streakBonus(best.stake, p.streak + 1)).toLocaleString() }) + ' · ' + t('entryCost', { n: (p.rookie ? 0 : best.stake).toLocaleString() }), () => ctl.play(p.rookie ? 0 : best.stake))
        : p.refillAt <= now ? big(t('refillGet', { n: REFILL.coins }), t('refillD'), () => void ctl.club.refill())
          : ads && p.adsLeft.coins ? big(t('videoCoins', { n: AD.coins.value }), t(video.said ?? 'videoLeft', { n: p.adsLeft.coins }), () => void video.watch('coins'))
          : big(t('playCpu'), p.cpuLeft ? t('cpuEarn', { n: REWARD.cpuMatch, k: p.cpuLeft }) : t('refillIn', { t: clock(p.refillAt - now) }), solo)}
      <Streak n={p.streak} />
    </section>
  );
}

/** The first taker of the team stands on the pitch behind the home screen, where a phone held upright has room for them. */
function useAce(on: boolean): void {
  const ctl = useCtl(), ace = useClub((s) => s.profile.squad.takers[0]!);
  useEffect(() => { if (!on || !matchMedia('(orientation: portrait) and (max-width: 600px)').matches) return; ctl.showcase(ace); return () => ctl.showcase(null); }, [ctl, on, ace]);
}
export function Title() {
  const t = useT(), done = useGame((s) => s.settings.tutorialDone), persistent = useGame((s) => s.persistent), net = useClub((s) => s.net), p = useClub((s) => s.profile), [card, setCard] = useState<Drawn | null>(null);
  useMenuNav(!card); useAce(done && !card);
  if (card) return <Opening cards={[card]} onDone={() => setCard(null)} />;
  return (
    <main className={done ? 'title home' : 'title'} data-menu>
      <header><h1>PK <br />DUEL</h1><button className="back" onClick={() => go('settings')}>{t('settings')}</button></header>
      <News />
      {net === 'online' ? <button className="me" onClick={() => go('profile')} title={t('profileT')}><Avatar avatar={p.avatar} fallback={p.squad.takers[0]!} /><b>{p.name}</b><TierBadge rating={p.rating} /><Purse /></button> : <div className="me"><span>{t(net === 'offline' ? 'offlineShort' : 'connecting')}</span></div>}
      <nav>
        {net === 'online' && done && <Fillers onCard={setCard} />}
        <Stage />
        {net === 'online' && done && <SeasonBar />}
        <button className="line solo-line" onClick={toSolo}><b>{t('practice')}</b><span>{t('soloD')}</span></button>
        <InstallHint />
        {!persistent && <p className="warn">{t('notSaved')}</p>}
      </nav>
    </main>
  );
}

/** Everything that needs no opponent. */
export function Solo() {
  const t = useT(), ctl = useCtl(), left = useClub((s) => s.profile.cpuLeft), online = useClub((s) => s.net === 'online'), open = (m: 'shootout' | 'shooter' | 'keeper') => { useGame.getState().set({ setupMode: m, opponent: null }); go('setup'); };
  const cup = useGame(s=>s.settings.cup);
  const modes: [Key, Key, () => void][] = [['shooter', 'shooterD', () => open('shooter')], ['keeper', 'keeperD', () => open('keeper')], ['drill', 'practiceD', () => go('practice')], ['tutorial', 'tutorialD', () => ctl.startTutorial('full')]];
  return <Panel title={t('practice')}><button className="big" data-primary onClick={() => open('shootout')}><b>{t('playCpu')}</b><span>{online && left ? t('cpuLeftN', { n: left, c: REWARD.cpuMatch }) : t('shootoutD')}</span></button><button className="line" onClick={()=>ctl.startCup()}><b>{t('cupT')} · {cup.stage+1}/3 🏅 {cup.medals}</b><span>{t(`cup${cup.stage}` as Key)} · {t('cupBest',{n:cup.best})}</span></button><div className="modes">{modes.map(([k, d, f]) => <button key={k} onClick={f}><b>{t(k)}</b><span>{t(d)}</span></button>)}</div><button className="more" onClick={() => go('stats')}>{t('stats')}</button></Panel>;
}

/** `docked`: one of the five places, so the way back is always at the bottom of the screen. */
export function Panel({ title, children, foot, split, wide, aside, onBack, docked }: { title: string; children: ReactNode; foot?: ReactNode; split?: boolean; wide?: boolean; aside?: ReactNode; onBack?: () => void; docked?: boolean }) {
  const t = useT(), home = useBack(), back = onBack ?? home; useMenuNav(true, back);
  return <main className={wide ? 'panel wide' : 'panel'} data-menu><header>{!docked && <button className="back" onClick={back}>{t('back')}</button>}<h2>{title}</h2>{aside}</header><div className={split ? 'body split' : 'body'}>{children}</div>{foot && <footer>{foot}</footer>}</main>;
}

export function Choice<V extends string | number>({ label, value, options, onPick, grid }: { grid?: boolean; label: string; value: V; options: readonly (readonly [V, string])[]; onPick: (v: V) => void }) {
  return <div className={grid ? 'choice grid' : 'choice'} role="group" aria-label={label}><span>{label}</span><div>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div></div>;
}

function Difficulties() {
  const t = useT(), ctl = useCtl(), d = useGame((s) => s.settings.difficulty);
  return <section><h3>{t('difficulty')}</h3><div className="levels">{DIFFICULTY_ORDER.map((k, i) => <button key={k} aria-pressed={k === d} onClick={() => ctl.saveSettings({ difficulty: k })}><i style={{ height: `${28 + i * 18}%` }} />{t(k)}</button>)}</div><p className="note">{t(`${d}D`)}</p></section>;
}

function Opponents({ role, value, onPick, random }: { role: 'shooter' | 'keeper'; value: string | null; onPick: (id: string | null) => void; random: boolean }) {
  const t = useT(), lang = useGame((s) => s.lang), list = role === 'shooter' ? SHOOTERS : KEEPERS, cur = list.find((o) => o.id === value);
  return (
    <section><h3>{t('opponent')}</h3>
      <div className="players">
        {random && <button aria-pressed={value === null} onClick={() => onPick(null)}><b>?</b><span>{t('random')}</span></button>}
        {list.map((o) => { const k = role === 'shooter' ? clubOf(o.club).outfield : clubOf(o.club).keeper; return <button key={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}><b style={{ background: k.shirt, color: k.shorts, outlineColor: k.accent }}>{o.number}</b><span>{cardText(lang, o, 'name')}<small>{cardText(lang, o, 'tag')}</small></span></button>; })}
      </div>
      {random && !cur && <p className="note">{t('changeNote')}</p>}
      {cur && <div className="scout"><p>{cardText(lang, cur, 'note')}</p><p><em>{t('scouting')}</em>{cardText(lang, cur, 'hint')}</p></div>}
    </section>
  );
}

export function Setup() {
  const t = useT(), ctl = useCtl(), mode = useGame((s) => s.setupMode), opponent = useGame((s) => s.opponent), difficulty = useGame((s) => s.settings.difficulty);
  return (
    <Panel split title={t(mode)} onBack={toSolo} foot={<button className="big" data-primary onClick={() => ctl.startMatch({ mode, difficulty, opponent })}><b>{t('start')}</b></button>}>
      <p className="lead">{t(`${mode}D`)}</p><Difficulties />
      <Opponents role={mode === 'keeper' ? 'shooter' : 'keeper'} value={opponent} random onPick={(id) => useGame.getState().set({ opponent: id })} />
    </Panel>
  );
}

export function Practice() {
  const t = useT(), ctl = useCtl(), difficulty = useGame((s) => s.settings.difficulty);
  const [role, setRole] = useState<'shooter' | 'keeper'>('keeper'), [scale, setScale] = useState(0.75), [marks, setMarks] = useState<'on' | 'off'>('on'), [feints, setFeints] = useState<'on' | 'off'>('off'), [kick, setKick] = useState<Technique | 'any'>('any');
  const [opp, setOpp] = useState<Record<'shooter' | 'keeper', string>>({ shooter: 'mizuno', keeper: 'aoi' });
  const start = () => {
    const s: Scenario = { human: role, view: role, shooter: opp.keeper, keeper: opp.shooter, difficulty: difficulty as Difficulty, patch: feints === 'off' ? { feintRate: 0 } : { feintRate: 1.5 }, scale, marks: marks === 'on' ? (role === 'keeper' ? 'shooter' : 'keeper') : null, gaze: marks === 'on' && feints === 'on', choose: true, ...(role === 'keeper' && kick !== 'any' ? { technique: kick } : {}) };
    ctl.startPractice(s);
  };
  const onOff = [['on', t('on')], ['off', t('off')]] as const;
  return (
    <Panel title={t('drill')} onBack={toSolo} foot={<button className="big" data-primary onClick={start}><b>{t('start')}</b></button>}>
      <Choice label={t('role')} value={role} options={[['keeper', t('keeper')], ['shooter', t('shooter')]]} onPick={setRole} />
      <Choice label={t('gameSpeed')} value={scale} options={[[0.5, '50%'], [0.75, '75%'], [1, '100%']]} onPick={setScale} />
      <Choice label={t('marks')} value={marks} options={onOff} onPick={setMarks} /><Choice label={t('feints')} value={feints} options={onOff} onPick={setFeints} />
      {role === 'keeper' && <Choice label={t('kicksT')} value={kick} options={[['any', t('anyKick')] as const, ...TECHNIQUE_ORDER.map((k) => [k, t(kickKey(k))] as const)]} onPick={setKick} grid />}
      <Difficulties />
      <Opponents role={role === 'keeper' ? 'shooter' : 'keeper'} value={opp[role]} random={false} onPick={(id) => id && setOpp({ ...opp, [role]: id })} />
      <p className="note">{t('practiceNote')}</p>
    </Panel>
  );
}

