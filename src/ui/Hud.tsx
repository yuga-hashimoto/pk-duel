import { useEffect, useState } from 'react';
import { TUTORIAL } from '../app/scenarios';
import { useGame } from '../app/store';
import { KICKS_EACH } from '../core/match';
import { cardOf } from '../core/cards';
import { DIFFICULTIES } from '../core/difficulty';
import { reasonText } from '../i18n';
import { useCtl, useMenuNav, useT } from './hooks';
import { Feints, kickKey, KickPicker } from './Kicks';
import { DuelBits, Matchup, useTeamName, Versus } from './Online';

function Dots({ kicks, slots }: { kicks: readonly boolean[]; slots: number }) {
  const n = Math.max(slots, kicks.length), from = n > 10 ? n - 5 : slots === KICKS_EACH && n > KICKS_EACH ? n - KICKS_EACH : 0;
  return <span className="dots">{Array.from({ length: n - from }, (_, i) => { const k = kicks[i + from]; return <i key={i} data-k={k === undefined ? '' : k ? 'in' : 'out'} />; })}</span>;
}

function Score() {
  const t = useT(), named = useTeamName(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang), so = h.mode === 'shootout' || h.mode === 'duel', m = useGame((s) => s.duel?.match);
  const opp = cardOf(h.opponent)?.profile, count = (k: readonly boolean[]) => k.filter(Boolean).length;
  if (h.mode === 'tutorial' || h.mode === 'practice') return <div className="score solo"><b>{t(h.mode)}</b><span className="who">{opp?.name[lang]}</span></div>;
  return (
    <div className="score">
      <div className="side you"><b>{m ? m.players[m.seat].name : t('you')}</b><Dots kicks={h.you} slots={so ? KICKS_EACH : 10} /><strong>{count(h.you)}</strong></div>
      {so ? <div className="side cpu"><strong>{count(h.cpu)}</strong><Dots kicks={h.cpu} slots={KICKS_EACH} /><b>{m ? named(m.players[m.seat ? 0 : 1]) : t('cpu')}</b></div> : null}
      <div className="meta">{h.stake ? <em>{t(h.stake)}</em> : null}<span>{t('kickN', { n: h.kick })}</span>{m ? null : <span>{t(h.difficulty)}</span>}<span className="who">{opp?.name[lang]}</span></div>
    </div>
  );
}

function Banner() {
  const t = useT(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang);
  if (!h.outcome || h.replay) return null;
  const w = DIFFICULTIES[h.difficulty].window * 1000, tm = h.timing;
  return (
    <div className={`banner ${h.success ? 'good' : 'bad'}`} role="status">
      <strong>{t(h.outcome)}</strong>
      {h.reason && <p>{reasonText(lang, h.reason)}</p>}
      <div className="chips">
        {h.signature && <span className="sig">{t('sigUsed')}</span>}<span>{t(kickKey(h.technique))}</span>
        {h.speed !== null && <span>{t('speed', { n: h.speed })}</span>}
        {h.reaction !== null && <span>{t('reaction', { n: h.reaction })}</span>}
        {tm !== null && <span>{t(tm < -280 ? 'early' : tm > w ? 'late' : 'perfect')}</span>}
      </div>
    </div>
  );
}

function TutorialCard() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), tu = h.tutorial;
  if (!tu) return null;
  const s = TUTORIAL[tu.step]!, over = h.outcome !== null;
  return (
    <aside className="tut" data-menu>
      <small>{tu.step + 1} / {TUTORIAL.length}</small><h3>{t(s.title)}</h3><p>{t(s.body)}</p>
      <div>{(tu.watch || tu.done) && <button data-primary onClick={() => ctl.tutorialNext()}>{tu.step === TUTORIAL.length - 1 ? t('tutDone') : t('next')}</button>}{over && !tu.watch && !tu.done && <span>{t('tryAgain')}</span>}<button className="ghost" onClick={() => ctl.quit()}>{t('skip')}</button></div>
    </aside>
  );
}

function RotateHint() {
  const t = useT(), [gone, setGone] = useState(false), [tall, setTall] = useState(false);
  useEffect(() => { const m = matchMedia('(orientation: portrait) and (max-width: 600px)'), f = () => setTall(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  if (!tall || gone) return null;
  return <button className="rotate" onClick={() => setGone(true)}>{t('rotate')} <u>{t('close')}</u></button>;
}

export function Play() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), paused = useGame((s) => s.paused), versus = useGame((s) => s.duel?.phase === 'versus');
  if (versus) return <div className="hud"><Versus />{paused && <Pause />}</div>;
  return (
    <div className={`hud ${h.replay ? 'letter' : ''}`}>
      <Score />
      <button className="pause" aria-label={t('pause')} onClick={() => ctl.pause()}><i /><i /></button>
      {h.intro && !h.tutorial && <div className={h.taker ? 'intro up' : 'intro'}>{t(h.role === 'shooter' ? 'roleShoot' : 'roleKeep')}</div>}
      {h.hint && (h.keys || !h.choosing) && <div className="hint">{t(h.hint)}</div>}
      <Matchup /><KickPicker /><Feints /><DuelBits />
      <Banner />
      {h.replay && <div className="replay"><b>{t('replay')}</b><span>{t('trueTell')}</span><small>{t('tapSkip')}</small></div>}
      <TutorialCard />{h.intro && !h.tutorial && h.kick === 1 && h.mode !== 'duel' && <RotateHint />}
      {paused && <Pause />}
    </div>
  );
}

function Pause() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel !== null); useMenuNav(true);
  if (duel) return <div className="veil" data-menu><h2>{t('online')}</h2><button className="big" data-primary autoFocus onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button onClick={() => ctl.quit()}>{t('giveUp')}</button><p>{t('giveUpD')}</p></div>;
  return <div className="veil" data-menu><h2>{t('pause')}</h2><button className="big" data-primary autoFocus onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button onClick={() => ctl.restart()}>{t('restart')}</button><button onClick={() => ctl.quit()}>{t('quit')}</button></div>;
}
