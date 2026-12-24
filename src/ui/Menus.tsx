import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useClub } from '../app/club';
import type { Scenario } from '../app/scenarios';
import { useGame, type Screen } from '../app/store';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { TECHNIQUE_ORDER } from '../core/kick';
import { clubOf, KEEPERS, SHOOTERS } from '../core/roster';
import type { Difficulty, Technique } from '../core/types';
import type { Key } from '../i18n';
import { InstallHint } from './Install';
import { useCtl, useMenuNav, useT } from './hooks';
import { kickKey } from './Kicks';
import { TierBadge } from './Online';

const go = (screen: Screen) => useGame.getState().set({ screen });
const useBack = () => useCallback(() => go('title'), []);

export function Purse() { const n = useClub((s) => s.profile.coins), t = useT(); return <span className="coin" aria-label={t('coins')}>{n.toLocaleString()}</span>; }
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
  return <aside className="news" role="status" onClick={() => useClub.getState().set({ news: null })}>{n.season && <p><b>{t('seasonOver', { m: Number(n.season.id.slice(5)), tier: t(`tier_${n.season.tier}`) })}</b><span className="coin">+{n.season.prize}</span></p>}{n.visit && <p><b>{t('visitT')}</b><span className="coin">+{n.visit}</span></p>}</aside>;
}
function Goals() {
  const t = useT(), g = useClub((s) => s.profile.goals), online = useClub((s) => s.net === 'online'); if (!online || !g.length) return null;
  return <section className="goals"><h3>{t('goalsT')}</h3><ul>{g.map((x) => <li key={x.kind} data-done={x.have >= x.need}><span>{t(`g_${x.kind}`, { n: x.need })}</span><i><u style={{ width: `${(x.have / x.need) * 100}%` }} /></i><b>{x.have}/{x.need}</b></li>)}</ul></section>;
}

export function Title() {
  const t = useT(), ctl = useCtl(), done = useGame((s) => s.settings.tutorialDone), persistent = useGame((s) => s.persistent), net = useClub((s) => s.net), p = useClub((s) => s.profile);
  useMenuNav(true);
  const tiles: [Key, Key, Screen][] = [['team', 'teamD', 'team'], ['scout', 'scoutD', 'scout'], ['ranking', 'rankingD', 'ranking'], ['solo', 'soloD', 'solo']];
  return (
    <main className="title" data-menu>
      <header><h1>PK <br />DUEL</h1><p>{t('tagline')}</p></header>
      <div className="me">{net === 'online' ? <><b>{p.name}</b><TierBadge rating={p.rating} /><Purse /></> : <span>{t(net === 'offline' ? 'offlineShort' : 'connecting')}</span>}</div>
      <nav>
        {!done && <button className="big" data-primary onClick={() => ctl.startTutorial()}><b>{t('tutorial')}</b><span>{t('tutorialD')}</span></button>}
        <button className={done ? 'big' : 'line'} {...(done ? { 'data-primary': true } : {})} onClick={() => ctl.toLobby()}><b>{t('online')}</b><span>{t('onlineD')}</span></button>
        <div className="modes">{tiles.map(([k, d, to]) => <button key={k} onClick={() => go(to)} data-dot={k === 'scout' && p.tickets > 0 ? '' : undefined}><b>{t(k)}</b><span>{t(d)}</span></button>)}</div>
        <Goals />
        <div className="links"><button onClick={() => go('stats')}>{t('stats')}</button><button onClick={() => go('settings')}>{t('settings')}</button></div>
        <InstallHint />
        {!persistent && <p className="warn">{t('notSaved')}</p>}
      </nav>
      <News />
    </main>
  );
}

/** Everything that needs no opponent. */
export function Solo() {
  const t = useT(), ctl = useCtl(), left = useClub((s) => s.profile.cpuLeft), online = useClub((s) => s.net === 'online'), open = (m: 'shootout' | 'shooter' | 'keeper') => { useGame.getState().set({ setupMode: m, opponent: null }); go('setup'); };
  const modes: [Key, Key, () => void][] = [['shooter', 'shooterD', () => open('shooter')], ['keeper', 'keeperD', () => open('keeper')], ['practice', 'practiceD', () => go('practice')], ['tutorial', 'tutorialD', () => ctl.startTutorial()]];
  return <Panel title={t('solo')}><button className="big" data-primary onClick={() => open('shootout')}><b>{t('shootout')}</b><span>{t('shootoutD')}</span></button><div className="modes">{modes.map(([k, d, f]) => <button key={k} onClick={f}><b>{t(k)}</b><span>{t(d)}</span></button>)}</div>{online && <p className="note">{t('cpuLeftN', { n: left })}</p>}</Panel>;
}

export function Panel({ title, children, foot, split, wide, aside, onBack }: { title: string; children: ReactNode; foot?: ReactNode; split?: boolean; wide?: boolean; aside?: ReactNode; onBack?: () => void }) {
  const t = useT(), home = useBack(), back = onBack ?? home; useMenuNav(true, back);
  return <main className={wide ? 'panel wide' : 'panel'} data-menu><header><button className="back" onClick={back}>{t('back')}</button><h2>{title}</h2>{aside}</header><div className={split ? 'body split' : 'body'}>{children}</div>{foot && <footer>{foot}</footer>}</main>;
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
        {list.map((o) => { const k = role === 'shooter' ? clubOf(o.club).outfield : clubOf(o.club).keeper; return <button key={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}><b style={{ background: k.shirt, color: k.shorts, outlineColor: k.accent }}>{o.number}</b><span>{o.name[lang]}<small>{o.tag[lang]}</small></span></button>; })}
      </div>
      {random && !cur && <p className="note">{t('changeNote')}</p>}
      {cur && <div className="scout"><p>{cur.note[lang]}</p><p><em>{t('scouting')}</em>{cur.hint[lang]}</p></div>}
    </section>
  );
}

export function Setup() {
  const t = useT(), ctl = useCtl(), mode = useGame((s) => s.setupMode), opponent = useGame((s) => s.opponent), difficulty = useGame((s) => s.settings.difficulty);
  return (
    <Panel split title={t(mode)} foot={<button className="big" data-primary onClick={() => ctl.startMatch({ mode, difficulty, opponent })}><b>{t('start')}</b></button>}>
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
    <Panel title={t('practice')} foot={<button className="big" data-primary onClick={start}><b>{t('start')}</b></button>}>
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
