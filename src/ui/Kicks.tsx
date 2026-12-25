import { useState } from 'react';
import { useGame } from '../app/store';
import { RUN_UP_ORDER, TECHNIQUE_ORDER } from '../core/kick';
import type { RunUp, Technique } from '../core/types';
import type { Key } from '../i18n';
import { useCtl, useT } from './hooks';

export const kickKey = (t: Technique): Key => `k_${t}`;
export const runKey = (r: RunUp): Key => `run${(r[0]!.toUpperCase() + r.slice(1)) as Capitalize<RunUp>}`;

/** The path of the ball from the spot (bottom) to the goal (top): the shape is the explanation. */
const PATHS: Readonly<Record<Technique, string>> = {
  inside: 'M14 33 L25 8', instep: 'M12 33 L27 6', curl: 'M14 33 C10 20 14 9 28 8', outside: 'M22 33 C28 22 26 12 12 8', knuckle: 'M14 33 C20 27 12 23 18 18 S16 11 25 7', low: 'M7 29 L15 26 L23 28 L33 25', panenka: 'M12 33 C10 2 26 0 26 16',
};
export function KickIcon({ kind }: { kind: Technique }) {
  return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 12 V4 H34 V12" className="net" /><path d={PATHS[kind]} className={`path ${kind}`} /><circle cx={kind === 'low' ? 7 : kind === 'outside' ? 22 : kind === 'instep' || kind === 'panenka' ? 12 : 14} cy={kind === 'low' ? 29 : 33} r="3.4" /></svg>;
}

/** The line your finger draws, for a right foot. The dot is where it starts. */
const FLICKS: Readonly<Record<Technique, string>> = {
  inside: 'M14 34 L25 12', instep: 'M12 35 L28 7', curl: 'M21 35 C35 26 33 13 17 8', outside: 'M19 35 C5 26 7 13 23 8', knuckle: 'M17 35 C36 27 4 17 23 7', low: 'M17 32 L23 21', panenka: 'M20 35 L20 6',
};
function FlickIcon({ kind, left }: { kind: Technique; left: boolean }) {
  const d = FLICKS[kind], [x, y] = d.slice(1).split(' ').map(Number);
  return <svg viewBox="0 0 40 40" aria-hidden="true"><defs><marker id="tip" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="currentColor" /></marker></defs><g transform={left && (kind === 'curl' || kind === 'outside') ? 'matrix(-1 0 0 1 40 0)' : undefined}><path d={d} className={`path ${kind}`} markerEnd="url(#tip)" /><circle cx={x} cy={y} r="3.4" /></g></svg>;
}

/** Shown while the ball waits on the spot. Everything else on the screen is there to swipe on, these buttons included. */
export function KickPicker() {
  const on = useGame((s) => s.hud.choosing), keys = useGame((s) => s.hud.keys);
  return on ? keys ? <KeyPicker /> : <Coach /> : null;
}

/** Fingers and mouse: one sentence on what to do, and the two things worth opening. */
function Coach() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), paused = useGame((s) => s.paused), [open, setOpen] = useState<'run' | 'kicks' | null>(null), mouse = ctl.hub.device === 'mouse', left = h.foot === 'left';
  const close = () => setOpen(null);
  return (
    <>
      <div className="picker">
        <p className="coach"><b>{t(mouse ? 'hShootStartMouse' : 'hShootStartTouch')}</b><small>{t(mouse ? 'coachMouseD' : 'coachD')}</small></p>
        <div className="tools"><button data-swipe aria-haspopup="dialog" onClick={() => setOpen('run')}>{t('runUpT')}<b>{t(runKey(h.runUp))}</b></button><button data-swipe aria-haspopup="dialog" onClick={() => setOpen('kicks')}>{t('kicksT')}<i>?</i></button></div>
      </div>
      {open && !paused && (
        <div className="sheet" onClick={close}>
          <section role="dialog" aria-label={t(open === 'run' ? 'runUpPick' : 'kicksT')} onClick={(e) => e.stopPropagation()}>
            <h3>{t(open === 'run' ? 'runUpPick' : 'kicksHow')}</h3>
            {open === 'run' ? <div className="runlist">{RUN_UP_ORDER.map((r) => <button key={r} aria-pressed={r === h.runUp} onClick={() => { ctl.choose(h.technique, r); close(); }}><b>{t(runKey(r))}</b><span>{t(`${runKey(r)}D` as Key)}</span></button>)}</div>
              : <><p>{t('flickRule')}</p><ul>{TECHNIQUE_ORDER.map((k) => <li key={k}><FlickIcon kind={k} left={left} /><b>{t(kickKey(k))}<em>{t(`g_${k}`)}</em></b><span>{t(`k_${k}D`)}</span></li>)}</ul><p>{t('lookHow')}</p></>}
            <button className="line" onClick={close}><b>{t('close')}</b></button>
          </section>
        </div>
      )}
    </>
  );
}

/** Keys and gamepads pick the kick from a list. */
function KeyPicker() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), done = (e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.blur();
  return (
    <div className="picker">
      <div className="kicks" role="group" aria-label={t('kicksT')}>{TECHNIQUE_ORDER.map((k, i) => <button key={k} aria-pressed={k === h.technique} onClick={(e) => { done(e); ctl.choose(k, h.runUp); }}><kbd>{i + 1}</kbd><KickIcon kind={k} /><span>{t(kickKey(k))}</span></button>)}</div>
      <div className="runs" role="group" aria-label={t('runUpT')}><b>{t('runUpT')}</b>{RUN_UP_ORDER.map((r) => <button key={r} aria-pressed={r === h.runUp} onClick={(e) => { done(e); ctl.choose(h.technique, r); }}>{t(runKey(r))}</button>)}</div>
      <p><b>{t(kickKey(h.technique))}</b> {t(`k_${h.technique}D`)} <span>{t(`${runKey(h.runUp)}D` as Key)}</span></p>
    </div>
  );
}

/** Tapped, they fake a step; a swipe that begins on one of them is a dive like any other. A click without a pointer comes from the keyboard or a screen reader. */
export function Feints() {
  const t = useT(), ctl = useCtl(), on = useGame((s) => s.hud.canFeint);
  if (!on) return null;
  return <div className="feints">{([-1, 1] as const).map((d) => <button key={d} data-swipe data-feint={d} onClick={(e) => { if (e.detail === 0) ctl.hub.feint(d); }}><i data-d={d} />{t(d < 0 ? 'fakeLeft' : 'fakeRight')}</button>)}</div>;
}
