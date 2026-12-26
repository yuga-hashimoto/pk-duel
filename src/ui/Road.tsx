import { useEffect, useRef, useState } from 'react';
import { useClub } from '../app/club';
import { dayOf, POINTS, ROAD, seasonEnd, stepsAt, type Drawn, type RoadStep } from '../core/economy';
import type { Profile, RoadReply } from '../core/account';
import { PASS } from '../core/shop';
import { useMoney } from '../app/money';
import { PassOffer } from './Store';
import { useCtl, useServerNow, useT } from './hooks';
import { Goals, NetGate, Panel, Purse } from './Menus';
import { Opening } from './Scout';

/** The month in Japan, where seasons change. */
export const monthOf = (now: number): number => new Date(dayOf(now) * 86_400_000).getUTCMonth() + 1;

/** A picture of what a step gives: a pile of coins, one unknown player, or ten of them. */
function Art({ step }: { step: RoadStep }) {
  if (step.card) return <svg className={`art r${step.card}`} viewBox="0 0 48 48" aria-hidden="true"><rect className="frame" x="9" y="2" width="30" height="44" rx="5" /><rect className="face" x="12" y="5" width="24" height="38" rx="3" /><path className="who-is" d="M24 12a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 43c0-9 5-15 12-15s12 6 12 15z" /></svg>;
  if (step.tickets) return <svg className="art ten" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="9" width="22" height="31" rx="4" transform="rotate(-16 16 24)" /><rect x="21" y="9" width="22" height="31" rx="4" transform="rotate(16 32 24)" /><rect x="12" y="6" width="24" height="35" rx="4" /><text x="24" y="30">10</text></svg>;
  return <svg className="art coins" viewBox="0 0 48 48" aria-hidden="true">{[[17, 36], [17, 29], [17, 22], [32, 38], [32, 31]].map(([x, y]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="12" ry="6" />)}</svg>;
}
/** The picture with its few words under it. */
export function Gift({ step }: { step: RoadStep }) {
  const t = useT();
  return <span className="gift"><Art step={step} /><b>{step.card ? (step.card === 5 ? '★5' : t('starsUp', { n: step.card })) : step.tickets ? t('tenFree') : step.coins!.toLocaleString()}</b></span>;
}

/** Gifts of the season that were reached and not picked up, on both tracks. */
export const waiting = (p: Profile): number => { const at = stepsAt(p.road.points); return Math.max(0, at - p.road.taken) + (p.pass ? Math.max(0, at - p.passTaken) : 0); };

/** How far the way to the next step is, from 0 to 1, and the points that make it up. */
export function toNext(points: number): { at: number; have: number; need: number; part: number } {
  const at = stepsAt(points), from = ROAD[at - 1]?.at ?? 0, need = (ROAD[at]?.at ?? from) - from, have = need ? points - from : 0;
  return { at, have, need, part: need ? have / need : 1 };
}

type State = '' | 'ready' | 'taken' | 'locked';
function Tile({ step, state, paid, busy, onTake }: { step: RoadStep; state: State; paid?: boolean; busy: boolean; onTake: () => void }) {
  const t = useT();
  return (
    <button className={paid ? 'tile paid' : 'tile'} data-state={state} disabled={state !== 'ready' || busy} onClick={onTake}>
      <Gift step={step} />
      {state === 'ready' && <em>{t('take')}</em>}
      {state === 'taken' && <i className="tick" aria-hidden="true">✓</i>}
      {state === 'locked' && <i className="lock" aria-hidden="true" />}
    </button>
  );
}

/** The twenty steps side by side: the pass above, free below, and the way walked between them. */
function Track({ second, busy, onTake }: { second: boolean; busy: boolean; onTake: () => void }) {
  const t = useT(), p = useClub((s) => s.profile), { points, taken } = p.road, at = stepsAt(points), box = useRef<HTMLDivElement>(null);
  // Opens at the first gift that waits, or at the step being walked to.
  const start = useRef(Math.min(taken, p.pass ? p.passTaken : taken, at, ROAD.length - 1));
  useEffect(() => {
    const el = box.current!, li = el.querySelectorAll('li')[start.current]!;
    el.scrollLeft = li.offsetLeft - li.offsetWidth / 3;
    // A mouse wheel only goes up and down: here it walks along the steps until their end.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || (e.deltaY < 0 ? el.scrollLeft <= 0 : el.scrollLeft >= el.scrollWidth - el.clientWidth - 1)) return;
      el.scrollLeft += e.deltaY; e.preventDefault();
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  return (
    <div className="lanes">
      {second && <p className="lane gold">{t('passLane')}</p>}
      <div className="track" ref={box} dir="ltr"><ol>{ROAD.map((s, i) => {
        const from = ROAD[i - 1]?.at ?? 0, part = Math.max(0, Math.min(1, (points - from) / (s.at - from)));
        return (
          <li key={s.at} data-reached={i < at ? '' : undefined} data-next={i === at ? '' : undefined}>
            {second && <Tile paid step={{ at: s.at, card: PASS[i]! }} state={!p.pass ? 'locked' : i < p.passTaken ? 'taken' : i < at ? 'ready' : ''} busy={busy} onTake={onTake} />}
            <span className="node"><u style={{ width: `${part * 100}%` }} /><b>{i + 1}</b></span>
            <Tile step={s} state={i < taken ? 'taken' : i < at ? 'ready' : ''} busy={busy} onTake={onTake} />
          </li>
        );
      })}</ol></div>
      {second && <p className="lane">{t('free')}</p>}
    </div>
  );
}

/** A month of gifts for playing: the free track, and beside it the pass's. */
export function Road() {
  const t = useT(), ctl = useCtl(), p = useClub((s) => s.profile), now = useServerNow(), { at, have, need, part } = toNext(p.road.points), ready = waiting(p), shop = useMoney((s) => s.money.shop);
  const [cards, setCards] = useState<readonly Drawn[] | null>(null), [got, setGot] = useState<RoadReply | null>(null), [busy, setBusy] = useState(false);
  const second = shop || p.pass;
  const take = async () => { if (busy) return; setBusy(true); try { const r = await ctl.club.road(); ctl.sound('cheer'); setGot(r); if (r.cards.length) setCards(r.cards); } catch { /* the page says that there is no connection */ } finally { setBusy(false); } };
  if (cards) return <Opening cards={cards} onDone={() => setCards(null)} />;
  return (
    <Panel wide title={t('passT')} aside={<Purse />}>
      <NetGate>
        <section className="road">
          <p className="ends">{t('seasonT', { m: monthOf(now) })}<small>{t('endsIn', { d: Math.max(1, Math.ceil((seasonEnd(now) - now) / 86_400_000)) })}</small></p>
          <div className="now">
            <span>{need ? t('roadNext', { n: need - have }) : t('roadEnd')}</span>
            <i><u style={{ width: `${part * 100}%` }} />{need > 0 && <small>{have} / {need}</small>}</i>
            <b className="step">{Math.min(at + 1, ROAD.length)}</b>
          </div>
          <p className="earn">{([['earnMatch', POINTS.match], ['earnWin', POINTS.win], ['goalsT', POINTS.goal]] as const).map(([k, n]) => <span key={k}>{t(k)}<b>+{n} pt</b></span>)}</p>
          {ready > 0 && <button className="big gold" data-primary disabled={busy} onClick={() => void take()}><b>{t('takeN', { n: ready })}</b></button>}
          {got && (got.coins > 0 || got.tickets > 0 || got.gems > 0) && <p className="got" role="status">{t('gotT')}{got.coins > 0 && <span className="coin">+{got.coins.toLocaleString()}</span>}{got.gems > 0 && <span className="gem">+{got.gems.toLocaleString()}</span>}{got.tickets > 0 && <span>{t('tenFree')} ×{got.tickets}</span>}</p>}
          <Track second={second} busy={busy} onTake={() => void take()} />
          <PassOffer />
        </section>
        <Goals />
      </NetGate>
    </Panel>
  );
}
