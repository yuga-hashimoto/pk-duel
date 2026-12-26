import { useState } from 'react';
import { useClub } from '../app/club';
import { dayOf, ROAD, seasonEnd, stepsAt, type Drawn, type RoadStep } from '../core/economy';
import type { Profile } from '../core/account';
import { PASS } from '../core/shop';
import { useMoney } from '../app/money';
import { PassOffer } from './Store';
import { useCtl, useServerNow, useT } from './hooks';
import { Goals, NetGate, Panel, Purse } from './Menus';
import { Opening } from './Scout';

/** The month in Japan, where seasons change. */
export const monthOf = (now: number): number => new Date(dayOf(now) * 86_400_000).getUTCMonth() + 1;
export function Gift({ step }: { step: RoadStep }) { const t = useT(); return step.card ? <em className={`gift r${step.card}`}>★{step.card}</em> : step.tickets ? <em className="gift ticket">{t('tenFree')}</em> : <em className="coin">{step.coins!.toLocaleString()}</em>; }

/** Gifts of the season that were reached and not picked up, on both tracks. */
export const waiting = (p: Profile): number => { const at = stepsAt(p.road.points); return Math.max(0, at - p.road.taken) + (p.pass ? Math.max(0, at - p.passTaken) : 0); };

/** A month of gifts for playing: the free track, and beside it the pass's. */
export function Road() {
  const t = useT(), ctl = useCtl(), p = useClub((s) => s.profile), { points, taken } = p.road, now = useServerNow(), at = stepsAt(points), next = ROAD[at], ready = waiting(p), shop = useMoney((s) => s.money.shop), [cards, setCards] = useState<readonly Drawn[] | null>(null), [busy, setBusy] = useState(false);
  const second = shop || p.pass;
  const take = async () => { if (busy) return; setBusy(true); try { const r = await ctl.club.road(); ctl.sound('cheer'); if (r.cards.length) setCards(r.cards); } catch { /* the page says that there is no connection */ } finally { setBusy(false); } };
  if (cards) return <Opening cards={cards} onDone={() => setCards(null)} />;
  return (
    <Panel title={t('seasonT', { m: monthOf(now) })} aside={<Purse />}>
      <NetGate>
        <section className="road">
          <p className="ends">{next ? t('roadNext', { n: next.at - points }) : t('roadEnd')}<small>{t('endsIn', { d: Math.max(1, Math.ceil((seasonEnd(now) - now) / 86_400_000)) })}</small></p>
          {ready > 0 && <button className="big" data-primary disabled={busy} onClick={() => void take()}><b>{t('takeN', { n: ready })}</b></button>}
          <ol>{ROAD.map((s, i) => <li key={s.at} data-state={i < taken ? 'taken' : i < at ? 'ready' : ''}><small>{s.at}</small><Gift step={s} />{second && <span className="paid" data-state={!p.pass ? 'locked' : i < p.passTaken ? 'taken' : i < at ? 'ready' : ''}><Gift step={{ at: s.at, card: PASS[i]! }} /></span>}</li>)}</ol>
          <p className="note">{t('roadD')}</p>
          <PassOffer />
        </section>
        <Goals />
      </NetGate>
    </Panel>
  );
}
