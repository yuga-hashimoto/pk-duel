import { useCallback, useState, type ReactNode } from 'react';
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

const go = (screen: Screen) => useGame.getState().set({ screen });
const useBack = () => useCallback(() => go('title'), []);

export function Title() {
  const t = useT(), ctl = useCtl(), done = useGame((s) => s.settings.tutorialDone), persistent = useGame((s) => s.persistent);
  useMenuNav(true);
  const open = (m: 'shootout' | 'shooter' | 'keeper') => { useGame.getState().set({ setupMode: m, opponent: null }); go('setup'); };
  const modes: [Key, Key, () => void][] = [['shooter', 'shooterD', () => open('shooter')], ['keeper', 'keeperD', () => open('keeper')], ['practice', 'practiceD', () => go('practice')], ['tutorial', 'tutorialD', () => ctl.startTutorial()]];
  return (
    <main className="title" data-menu>
      <header><h1>PK <br />DUEL</h1><p>{t('tagline')}</p></header>
      <nav>
        {done ? <button className="big" data-primary onClick={() => open('shootout')}><b>{t('shootout')}</b><span>{t('shootoutD')}</span></button>
          : <button className="big" data-primary onClick={() => ctl.startTutorial()}><b>{t('tutorial')}</b><span>{t('tutorialD')}</span></button>}
        <div className="modes">
          {!done && <button onClick={() => open('shootout')}><b>{t('shootout')}</b><span>{t('shootoutD')}</span></button>}
          {modes.filter(([k]) => done || k !== 'tutorial').map(([k, d, f]) => <button key={k} onClick={f}><b>{t(k)}</b><span>{t(d)}</span></button>)}
        </div>
        <div className="links"><button onClick={() => go('stats')}>{t('stats')}</button><button onClick={() => go('settings')}>{t('settings')}</button></div>
        <InstallHint />
        {!persistent && <p className="warn">{t('notSaved')}</p>}
      </nav>
    </main>
  );
}

export function Panel({ title, children, foot, split }: { title: string; children: ReactNode; foot?: ReactNode; split?: boolean }) {
  const t = useT(), back = useBack(); useMenuNav(true, back);
  return <main className="panel" data-menu><header><button className="back" onClick={back}>{t('back')}</button><h2>{title}</h2></header><div className={split ? 'body split' : 'body'}>{children}</div>{foot && <footer>{foot}</footer>}</main>;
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
    const s: Scenario = { human: role, view: role, shooter: opp.keeper, keeper: opp.shooter, difficulty: difficulty as Difficulty, patch: feints === 'off' ? { feintRate: 0 } : { feintRate: 1.5 }, scale, marks: marks === 'on' ? (role === 'keeper' ? 'shooter' : 'keeper') : null, gaze: marks === 'on' && feints === 'on', ring: true, choose: true, ...(role === 'keeper' && kick !== 'any' ? { technique: kick } : {}) };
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
