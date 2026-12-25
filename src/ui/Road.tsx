import { useState } from 'react';
import { useClub } from '../app/club';
import { dayOf, ROAD, seasonEnd, stepsAt, type Drawn, type RoadStep } from '../core/economy';
import { useCtl, useServerNow, useT } from './hooks';
import { Goals, NetGate, Panel, Purse } from './Menus';
import { Opening } from './Scout';

/** The month in Japan, where seasons change. */
export const monthOf = (now: number): number => new Date(dayOf(now) * 86_400_000).getUTCMonth() + 1;
export function Gift({ step }: { step: RoadStep }) { const t = useT(); return step.card ? <em className={`gift r${step.card}`}>★{step.card}</em> : step.tickets ? <em className="gift ticket">{t('tenFree')}</em> : <em className="coin">{step.coins!.toLocaleString()}</em>; }

/** A month of gifts for playing. Everything on it is free. */
export function Road() {
  const t = useT(), ctl = useCtl(), { points, taken } = useClub((s) => s.profile.road), now = useServerNow(), at = stepsAt(points), next = ROAD[at], [cards, setCards] = useState<readonly Drawn[] | null>(null), [busy, setBusy] = useState(false);
  const take = async () => { if (busy) return; setBusy(true); try { const r = await ctl.club.road(); ctl.sound('cheer'); if (r.cards.length) setCards(r.cards); } catch { /* the page says that there is no connection */ } finally { setBusy(false); } };
  if (cards) return <Opening cards={cards} onDone={() => setCards(null)} />;
  return (
    <Panel title={t('seasonT', { m: monthOf(now) })} aside={<Purse />}>
      <NetGate>
        <section className="road">
          <p className="ends">{next ? t('roadNext', { n: next.at - points }) : t('roadEnd')}<small>{t('endsIn', { d: Math.max(1, Math.ceil((seasonEnd(now) - now) / 86_400_000)) })}</small></p>
          {at > taken && <button className="big" data-primary disabled={busy} onClick={() => void take()}><b>{t('takeN', { n: at - taken })}</b></button>}
          <ol>{ROAD.map((s, i) => <li key={s.at} data-state={i < taken ? 'taken' : i < at ? 'ready' : ''}><small>{s.at}</small><Gift step={s} /></li>)}</ol>
          <p className="note">{t('roadD')}</p>
        </section>
        <Goals />
      </NetGate>
    </Panel>
  );
}
