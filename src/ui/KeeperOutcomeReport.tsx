import type {KeeperOutcomeCounts} from '../app/practiceProgress';
import {useT} from './hooks';

/** Saves are measured against shots on target; misses and posts are no-goal
 * kicks, not saves. Keep both denominators visible, without changing old records. */
export function KeeperOutcomeReport({outcomes}:{outcomes:KeeperOutcomeCounts}){
  const t=useT(),{saves,goals,offTarget}=outcomes,onTarget=saves+goals,total=onTarget+offTarget,noGoal=saves+offTarget;
  const ratio=(success:number,attempts:number)=>`${attempts?Math.round(100*success/attempts)+'%':'–'} · ${success}/${attempts}`;
  return <section className="keeper-outcome-report">
    <div data-keeper-stat="on-target"><b>{t('saves')} · {t('rate')}</b><strong>{ratio(saves,onTarget)}</strong><small>{t('formScope')}</small></div>
    <div data-keeper-stat="no-goal"><b>{t('noGoalKicks')}</b><strong>{ratio(noGoal,total)}</strong><small>{t('kicks')} {total}</small></div>
  </section>;
}
