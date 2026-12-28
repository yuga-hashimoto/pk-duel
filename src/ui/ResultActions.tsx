import { useRef, useState, type ReactNode } from 'react';
import {Capacitor} from '@capacitor/core';
import { dailyScoreText, survivalScoreText, soloScoreText, scoreText, shareScore, shareNativeScore, withLink, type DailyScoreModel, type SurvivalScoreModel, type SoloScoreModel, type ShareStatus } from '../app/shareScore';
import { useGame, type ReviewedKick } from '../app/store';
import { cardText,reasonText } from '../i18n';
import { cardOf } from '../core/cards';
import { OpponentScout } from './OpponentScout';
import { CourseMap } from './CourseMap';
import type { ReasonCode } from '../core/session';
import { useCtl, useT } from './hooks';
import { formKey,recordedKickKey } from './Kicks';
import { DailyScoreImage, SurvivalScoreImage, SoloScoreImage, ScoreImage } from './ScoreImage';
import { ShareWords } from './ImageExportActions';
import { useGameLink } from './useGameLink';
import { countEvent } from '../app/count';

const SHOOT_MISTAKES: readonly ReasonCode[] = ['releasedEarly', 'releasedLate', 'noRelease', 'overpowered', 'tooWeak', 'keeperRead', 'tooCentral', 'frame'];
const KEEP_MISTAKES: readonly ReasonCode[] = ['divedEarly', 'fooled', 'wrongWay', 'tooLate', 'justShort', 'stayed'];

/** Old or malformed records must not show a different kind of rival. */
function rivalForKick(k:ReviewedKick){const c=cardOf(k.opponentId);return c?.kind===(k.role==='shooter'?'keeper':'taker')?c:null;}

/** Prefer a recurring actionable mistake, with the latest matching kick as the practice setup. */
function MatchCoach({ kicks }: { kicks: readonly ReviewedKick[] }) {
  const t = useT(), ctl = useCtl(), lang = useGame((s) => s.lang);
  const groups = new Map<ReasonCode, { index: number; count: number; reason: ReasonCode }>();
  kicks.forEach((k, index) => {
    if (k.success || !k.reason || !(k.role === 'shooter' ? SHOOT_MISTAKES.includes(k.reason)
      : k.outcome === 'goal' && KEEP_MISTAKES.includes(k.reason))) return;
    groups.set(k.reason, { index, count: (groups.get(k.reason)?.count ?? 0) + 1, reason: k.reason });
  });
  const focus = [...groups.values()].sort((a, b) => b.count - a.count || b.index - a.index)[0];
  if (!focus) return null;
  const rival=rivalForKick(kicks[focus.index]!);
  return <aside className="res-coach">
    <h3>{t('drill')} · {t('kickN', { n: focus.index + 1 })} · {t(kicks[focus.index]!.role === 'shooter' ? 'roleShoot' : 'roleKeep')}</h3>
    <p>{focus.count > 1 && <b>{focus.count}× </b>}{reasonText(lang, focus.reason)}</p>
    {rival&&<small className="res-coach-rival">{t('opponent')}: {cardText(lang,rival.profile,'name')}</small>}
    <button onClick={() => ctl.practiceFromResult(focus.index)}>{t('rvRetry')}</button>
  </aside>;
}

function Review({ kicks }: { kicks: readonly ReviewedKick[] }) {
  const t=useT(),ctl=useCtl(),lang=useGame(s=>s.lang),[open,setOpen]=useState<{index:number;kind:'scout'|'course'}|null>(null),[failuresOnly,setFailuresOnly]=useState(false);
  // A keeper cannot be blamed for an opponent's off-target shot.
  const failed=(k:ReviewedKick)=>!k.success&&(k.role==='shooter'||k.outcome==='goal');
  const failures=kicks.filter(failed).length;
  const filter=(value:boolean)=>{setFailuresOnly(value);setOpen(null);};
  const toggle=(index:number,kind:'scout'|'course')=>setOpen(v=>v?.index===index&&v.kind===kind?null:{index,kind});
  return <>
    {kicks.length>1&&<div className="review-filters" role="group" aria-label={t('matchReview')}>
      <button className="review-all" aria-pressed={!failuresOnly} onClick={()=>filter(false)}>{t('reviewAllKicks')} {kicks.length}</button>
      <button className="review-failures" aria-pressed={failuresOnly} disabled={!failures} onClick={()=>filter(true)}>{t('reviewFailed')} {failures}</button>
    </div>}
    <ol className="res-review">
    {kicks.map((kick,i)=>{
      if(failuresOnly&&!failed(kick))return null;
      const rival=rivalForKick(kick),technique=recordedKickKey(kick);
      return <li key={i} data-review-index={i}>
        <div><span>{t('kickN',{n:i+1})} · {t(kick.role==='shooter'?'roleShoot':'roleKeep')}</span>
          <strong data-success={kick.success}>{t(kick.outcome)}</strong></div>
        <small>{technique&&<>{t(technique)} · </>}{t('speed',{n:Math.round(kick.speed*3.6)})}</small>
        {rival&&<small className="review-opponent" data-review-opponent={rival.id}>{t('opponent')}: {cardText(lang,rival.profile,'name')}{rival.kind==='taker'&&<> · {t('form')}: {t(formKey(rival.profile.form))}</>}</small>}
        {kick.reason&&<p>{reasonText(lang,kick.reason)}</p>}
        <div className="res-review-actions">
          <button className="review-retry" aria-label={`${t('kickN',{n:i+1})} · ${t('rvRetry')}`} onClick={()=>ctl.practiceFromResult(i)}>{t('practice')} · {t('rvRetry')}</button>
          <button className="review-course" aria-expanded={open?.index===i&&open.kind==='course'} aria-label={`${t('kickN',{n:i+1})} · ${t('courseMap')}`} onClick={()=>toggle(i,'course')}>{t('courseMap')}</button>
          {rival&&<button className="review-scout" aria-expanded={open?.index===i&&open.kind==='scout'} aria-label={`${t('kickN',{n:i+1})} · ${t('scouting')}`} onClick={()=>toggle(i,'scout')}>{t('scouting')}</button>}
        </div>
        {open?.index===i&&open.kind==='scout'&&rival&&<OpponentScout card={rival} difficulty={kick.difficulty}/>}
        {open?.index===i&&open.kind==='course'&&<section className="review-course-map" aria-label={t('courseMap')}><CourseMap result={kick} role={kick.role}/></section>}
      </li>;
    })}
  </ol></>;
}

/** `dare`: a daily result, sent as a challenge to beat it. */
export function ScorePreview({ text: result, dare, children }: { text: string; dare?: { day: number; score: number }; children: ReactNode }) {
  const t=useT(),link=useGameLink(dare&&{kind:'dare',...dare}),text=withLink(result,link,dare&&t('dareAsk')),native=Capacitor.isNativePlatform(),[status,setStatus]=useState<ShareStatus>('idle'),[busy,setBusy]=useState(false),pending=useRef(false);
  const share=async()=>{
    if(pending.current)return;
    pending.current=true;setBusy(true);setStatus('idle');
    countEvent('share');
    try{setStatus(await (native?shareNativeScore(text):shareScore(navigator,text)));}
    finally{pending.current=false;setBusy(false);}
  };
  return <div className="res-preview">
    <textarea aria-label={t('finished')} readOnly rows={dare?5:4} value={text} onFocus={(e) => e.currentTarget.select()} />
    <div role="status">{status==='copied'?t('copied'):native&&status==='manual'?t('e_bad'):null}</div>
    {(native||status!=='manual')&&<button disabled={busy} onClick={()=>void share()}>
      {t(native||typeof navigator.share==='function'?'shareScore':'copy')}
    </button>}
    <ShareWords.Provider value={text}>{children}</ShareWords.Provider>
  </div>;
}

/** Online games have no local drill. One-player scores never fabricate an opposing row. */
export function ResultActions({ kicks, score, daily, dare, survival, solo }: {
  kicks?: readonly ReviewedKick[];
  daily?: DailyScoreModel|null;
  dare?: { day: number; score: number };
  survival?: SurvivalScoreModel|null;
  solo?: SoloScoreModel|null;
  score?: { you: readonly boolean[]; them: readonly boolean[]; cpu: boolean };
}) {
  const t = useT(), [open, setOpen] = useState<'review' | 'share' | null>(null);
  const toggle = (tab: typeof open) => setOpen(open === tab ? null : tab);
  const otherLabel=score?.cpu?'AI':t('opponent');
  return <section className="res-actions res-card">
    <div>
      {!!kicks?.length && <button aria-label={t('matchReview')} aria-expanded={open === 'review'} onClick={() => toggle('review')}>{t('matchReview')}</button>}
      {(score||daily||survival||solo) && <button aria-label={t('shareScore')} aria-expanded={open === 'share'} onClick={() => toggle('share')}>{t('shareScore')}</button>}
    </div>
    {!!kicks?.length && <MatchCoach kicks={kicks} />}
    {open === 'review' && kicks && <Review kicks={kicks} />}
    {open==='share'&&score&&<ScorePreview text={scoreText(score.you,score.them,t('you'),otherLabel,t('appName'))}><ScoreImage you={score.you} them={score.them} ownLabel={t('you')} otherLabel={otherLabel}/></ScorePreview>}
    {open==='share'&&!score&&daily&&<ScorePreview text={dailyScoreText(daily,t('appName'))} dare={dare}><DailyScoreImage model={daily}/></ScorePreview>}
    {open==='share'&&!score&&!daily&&survival&&<ScorePreview text={survivalScoreText(survival,t('appName'))}><SurvivalScoreImage model={survival}/></ScorePreview>}
    {open==='share'&&!score&&!daily&&!survival&&solo&&<ScorePreview text={soloScoreText(solo,t('appName'))}><SoloScoreImage model={solo}/></ScorePreview>}
  </section>;
}
