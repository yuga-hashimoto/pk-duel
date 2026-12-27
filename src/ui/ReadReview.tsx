import type { ReadDrillResult, ReadVerdict } from '../core/readDrill';
import { useT } from './hooks';

export const readDirectionKey=(side:-1|0|1)=>side<0?'left':side>0?'right':'readCenter';
export const readVerdictKey=(verdict:ReadVerdict)=>({correct:'readDrillCorrect',wrong:'readDrillWrong',late:'readDrillLate',noCommit:'readDrillNoCommit'} as const)[verdict];

/** Show the accepted input, not an inferred dive or a result-based verdict. */
export function ReadReview({result}:{result:ReadDrillResult}) {
  const t=useT(),{side,choice,commitMs,verdict}=result;
  return <section className="read-analysis" aria-label={t('readDrillT')}>
    <h3>{t('readDrillT')} · <span data-correct={verdict==='correct'}>{t(readVerdictKey(verdict))}</span></h3>
    <dl>
      <div data-read-intended><dt>{t('rvCpuDecision')}</dt><dd>{t(readDirectionKey(side))}</dd></div>
      <div data-read-choice><dt>{t('rvOwnDecision')}</dt><dd>{choice===null?t('rvNoInput'):t(readDirectionKey(choice))}</dd></div>
    </dl>
    <p data-read-time>{t('rvInput',{n:commitMs===null?'–':`${commitMs>0?'+':''}${commitMs}ms`})}</p>
    <p>{t('rvClock')}</p>
  </section>;
}
