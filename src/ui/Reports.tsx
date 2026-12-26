import { useEffect, useMemo, useState } from 'react';
import { useClub } from '../app/club';
import { useGame } from '../app/store';
import { NAME_MAX } from '../core/account';
import { DIFFICULTY_ORDER } from '../core/difficulty';
import { TECHNIQUE_ORDER } from '../core/kick';
import { REAL } from '../core/realData';
import { bestStreak, counted, strengths, summarize, techniqueStats, zoneStats, type ZoneStat } from '../core/stats';
import type { Role } from '../core/types';
import { LANGS, LANGUAGES, type Key } from '../i18n';
import type { Settings } from '../storage/db';
import { useCtl, useMenuNav, useT } from './hooks';
import { useMoney } from '../app/money';
import { LegalLinks } from './Store';
import { KickIcon, kickKey } from './Kicks';
import { Choice, Panel } from './Menus';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
const ms = (v: number | null) => (v === null ? '–' : `${Math.round(v)}ms`);
const Stat = ({ label, value }: { label: string; value: string | number }) => <div className="stat"><dt>{label}</dt><dd>{value}</dd></div>;

/** Goal seen by the shooter; colour strength = success rate, number = successes / attempts. */
function Goal({ zones, label }: { zones: readonly ZoneStat[]; label: string }) {
  const t = useT();
  return <figure className="goal"><figcaption>{label}</figcaption><div>{[3, 4, 5, 0, 1, 2].map((i) => { const z = zones[i]!, r = z.attempts ? z.success / z.attempts : 0; return <span key={i} aria-label={`${t(`z${i}` as Key)} ${z.success}/${z.attempts}`} style={{ background: z.attempts ? `rgba(200,255,46,${0.1 + r * 0.75})` : undefined, color: r > 0.45 ? '#0a1000' : undefined }}><b>{z.attempts ? pct(r) : '–'}</b>{z.success}/{z.attempts}</span>; })}</div></figure>;
}

function RoleReport({ role }: { role: Role }) {
  const t = useT(), all = useGame((s) => s.records), r = useMemo(() => counted(all), [all]);
  const s = summarize(r, { role }), z = zoneStats(r, role), best = strengths(r, role), last = r.filter((k) => k.role === role).slice(-20), byKick = techniqueStats(r, role);
  if (!s.kicks) return <p className="note">{t('noData')}</p>;
  return (
    <>
      <dl className="stats"><Stat label={t('rate')} value={pct(s.rate)} /><Stat label={t('kicks')} value={s.kicks} /><Stat label={t('avgReaction')} value={ms(s.reactionMs)} /><Stat label={t('bestReaction')} value={ms(s.bestReactionMs)} />{role === 'shooter' && <Stat label={t('avgTiming')} value={ms(s.leadMs)} />}<Stat label={t('best')} value={bestStreak(r, role)} /></dl>
      <Goal zones={z} label={t(role === 'shooter' ? 'zonesShoot' : 'zonesKeep')} />
      {best.best !== null && best.worst !== null ? <p className="verdict"><span>{t('strong', { z: t(`z${best.best}` as Key) })}</span><span>{t('weak', { z: t(`z${best.worst}` as Key) })}</span></p> : <p className="note">{t('needMore')}</p>}
      <p className="pro">{t(role === 'shooter' ? 'proShoot' : 'proKeep', { n: Math.round((role === 'shooter' ? REAL.goal : REAL.saved) * 100) })} <small>{t('source')}</small></p>
      {Object.keys(byKick).length > 0 && <><h3>{t(role === 'shooter' ? 'byKick' : 'byKickFaced')}</h3><ul className="bars kinds">{TECHNIQUE_ORDER.flatMap((k) => { const x = byKick[k]; return x ? [<li key={k}><span><KickIcon kind={k} />{t(kickKey(k))}</span><i><u style={{ width: `${(x.success / x.attempts) * 100}%` }} /></i><b>{x.success}/{x.attempts}</b></li>] : []; })}</ul></>}
      <h3>{t('recent')}</h3><div className="recent">{last.map((k, i) => <i key={i} data-k={k.success ? 'in' : 'out'} />)}</div>
      <h3>{t('byDifficulty')}</h3><ul className="bars">{DIFFICULTY_ORDER.map((d) => { const x = summarize(r, { role, difficulty: d }); return <li key={d}><span>{t(d)}</span><i><u style={{ width: `${(x.rate ?? 0) * 100}%` }} /></i><b>{pct(x.rate)}</b></li>; })}</ul>
    </>
  );
}

export function Stats() {
  const t = useT(), ctl = useCtl(), n = useGame((s) => s.records.length), [role, setRole] = useState<Role>('shooter'), [sure, setSure] = useState(false);
  return (
    <Panel title={t('stats')}>
      <div className="tabs">{(['shooter', 'keeper'] as const).map((k) => <button key={k} aria-pressed={k === role} onClick={() => setRole(k)}>{t(k)}</button>)}</div>
      <RoleReport role={role} />
      {n > 0 && <p className="erase"><button onClick={() => { if (sure) void ctl.clearRecords(); setSure(!sure); }}>{t('clear')}</button>{sure && <span>{t('clearSure')}</span>}</p>}
    </Panel>
  );
}

export function Result() {
  const t = useT(), ctl = useCtl(), r = useGame((s) => s.result); useMenuNav(true);
  if (!r) return null;
  const n = (k: readonly boolean[]) => k.filter(Boolean).length, s = summarize(r.kicks), good = r.won ?? n(r.you) >= 5;
  return (
    <main className={`final ${good ? 'good' : 'bad'}`} data-menu>
      <h2>{r.won === null ? t('finished') : t(r.won ? 'won' : 'lost')}</h2>
      <p className="tally">{r.won === null ? <><b>{n(r.you)}</b><i>/</i><b>{r.you.length}</b></> : <><b>{n(r.you)}</b><i>–</i><b>{n(r.cpu)}</b></>}</p>
      <dl className="stats">
        {r.mode !== 'keeper' && <Stat label={t('goals')} value={r.kicks.filter((k) => k.role === 'shooter' && k.success).length} />}{r.mode !== 'shooter' && <Stat label={t('saves')} value={r.kicks.filter((k) => k.role === 'keeper' && k.success).length} />}
        <Stat label={t('avgReaction')} value={ms(s.reactionMs)} />{r.mode !== 'keeper' && <Stat label={t('avgTiming')} value={ms(s.leadMs)} />}
      </dl>
      <button className="big" data-primary onClick={() => ctl.restart()}><b>{t(r.cup && r.won ? 'cupNext' : 'again')}</b></button>
      <div className="links"><button onClick={() => useGame.getState().set({ screen: 'stats' })}>{t('stats')}</button><button onClick={() => useGame.getState().set({ screen: 'title' })}>{t('quit')}</button></div>
    </main>
  );
}

/** Name, and the key that moves the account to another device. */
function Account() {
  const t = useT(), ctl = useCtl(), online = useClub((s) => s.net === 'online'), current = useClub((s) => s.profile.name), [name, setName] = useState<string | null>(null), [shown, setShown] = useState(false), [key, setKey] = useState(''), [said, setSaid] = useState<Key | null>(null);
  if (!online) return null;
  return (
    <section className="account"><h3>{t('nameT')}</h3>
      <form onSubmit={(e) => { e.preventDefault(); if (name?.trim()) void ctl.club.rename(name).then(() => setName(null), () => setSaid('e_offline')); }}><input maxLength={NAME_MAX} aria-label={t('nameT')} value={name ?? current} onChange={(e) => setName(e.target.value)} /><button className="line" disabled={!name?.trim() || name === current}><b>{t('save')}</b></button></form>
      <h3>{t('moveT')}</h3><p className="note">{t('moveD')}</p>
      {shown ? <div className="key"><code>{ctl.club.token}</code><button className="line" onClick={() => void navigator.clipboard.writeText(ctl.club.token ?? '').then(() => setSaid('copied'), () => undefined)}><b>{t('copy')}</b></button></div> : <button className="line" onClick={() => setShown(true)}><b>{t('showKey')}</b></button>}
      <form onSubmit={(e) => { e.preventDefault(); void ctl.club.adopt(key).then((ok) => { setSaid(ok ? 'adopted' : 'adoptFail'); if (ok) { setKey(''); setShown(false); } }); }}><input autoComplete="off" spellCheck={false} aria-label={t('enterKey')} placeholder={t('enterKey')} value={key} onChange={(e) => setKey(e.target.value)} /><button className="line" disabled={key.trim().length < 60}><b>{t('adopt')}</b></button></form>
      {key && <p className="warn">{t('adoptWarn')}</p>}{said && <p role="status">{t(said)}</p>}
      <Removal />
    </section>
  );
}

/** The account and everything in it, gone for good: asked twice. */
function Removal() {
  const t = useT(), ctl = useCtl(), [sure, setSure] = useState(false), [failed, setFailed] = useState(false);
  const remove = async () => { if (await ctl.club.remove()) location.reload(); else setFailed(true); };
  return (
    <>
      <h3>{t('removeT')}</h3>
      {sure ? <><p className="warn">{t('removeSure')}</p><button className="line danger" onClick={() => void remove()}><b>{t('removeYes')}</b></button><button className="more" onClick={() => setSure(false)}>{t('cancel')}</button></> : <button className="line" onClick={() => setSure(true)}><b>{t('removeAsk')}</b></button>}
      {failed && <p className="warn" role="alert">{t('e_offline')}</p>}
    </>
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
  const t = useT(), ctl = useCtl(), s = useGame((x) => x.settings), save = ctl.saveSettings.bind(ctl);
  const onOff = [['on', t('on')], ['off', t('off')]] as const, flag = (k: 'haptics' | 'shake') => <Choice label={t(k)} value={s[k] ? 'on' : 'off'} options={onOff} onPick={(v) => save({ [k]: v === 'on' })} />;
  const slide = (k: 'master' | 'crowd' | 'sfx' | 'sensitivity', lo: number, hi: number) => <label className="slide"><span>{t(k)}</span><input type="range" min={lo} max={hi} step={0.05} value={s[k]} onChange={(e) => save({ [k]: Number(e.target.value) })} /><b>{Math.round(s[k] * 100)}</b></label>;
  return (
    <Panel title={t('settings')}>
      <Languages value={s.language} onPick={(language) => save({ language })} />
      {slide('master', 0, 1)}{slide('crowd', 0, 1)}{slide('sfx', 0, 1)}
      <Choice label={t('quality')} value={s.quality} options={[['auto', t('auto')], ['low', t('low')], ['medium', t('medium')], ['high', t('high')]]} onPick={(quality) => save({ quality })} />
      <Choice label={t('ambience')} value={s.ambience} options={[['auto', t('auto')], ['day', t('day')], ['dusk', t('dusk')], ['night', t('night')], ['rain', t('rain')]]} onPick={(ambience) => save({ ambience })} />
      <Choice label={t('foot')} value={s.foot} options={[['right', t('right')], ['left', t('left')]]} onPick={(foot) => save({ foot })} />
      {slide('sensitivity', 0.5, 2)}
      <Choice label={t('aid')} value={s.aid} options={[['auto', t('auto')], ...onOff]} onPick={(aid) => save({ aid })} />
      <Choice label={t('replays')} value={s.replay} options={[['all', t('all')], ['highlights', t('highlights')], ['off', t('off')]]} onPick={(replay) => save({ replay })} />
      {flag('haptics')}{flag('shake')}
      <Account />
      <AdChoices />
      <LegalLinks />
    </Panel>
  );
}

