import { recommendQuality } from '../render/quality';
import { useState } from 'react';
import { useGame } from '../app/store';
import { useCtl, useT } from './hooks';
import { Choice } from './Menus';
import type { Settings } from '../storage/db';

/** Show the actual renderer tier separately from the choice for the next launch. */
export function GraphicsChoice() {
  const t = useT(), ctl = useCtl(), quality = useGame(s => s.settings.quality), persistent = useGame(s => s.persistent);
  const [applying,setApplying] = useState(false), [blocked,setBlocked] = useState(false);
  const pending = quality !== ctl.qualityAtBoot, measured=ctl.gameplayPerformance;
  const suggestion=!pending&&persistent?recommendQuality(ctl.view.tier,measured):null;
  const pick = (q: Settings['quality']) => { if (applying) return; setBlocked(false); ctl.saveSettings({quality:q}); };
  const apply = async () => {
    if (applying || !persistent || !pending) return;
    setApplying(true);setBlocked(false);
    const ok = await ctl.restartWithQuality().catch(() => false);
    if (!ok) { setApplying(false);setBlocked(true); }
  };
  return <section className="graphics-choice">
    <Choice label={t('quality')} value={quality} options={[['auto',t('auto')],['low',t('low')],['medium',t('medium')],['high',t('high')]] as const} onPick={pick}/>
    <p>{t('qualityNow',{q:t(ctl.view.tier)})}</p>
    {ctl.view.hdrAvailable===false&&ctl.view.requestedTier!=='low'&&<p className="quality-fallback" role="status">{t('qualityFallback')}</p>}
    {measured&&<p className="quality-measurement">{t('qualityFps',{fps:Math.round(measured.fps),ms:measured.p95Ms.toFixed(1)})}</p>}
    {suggestion&&<button className="line quality-suggestion" onClick={()=>pick(suggestion)}>{t('qualitySuggest',{q:t(suggestion)})}</button>}
    {pending && <>
      <p>{t('qualityPending')}</p>
      <button className="quality-apply" disabled={applying || !persistent} onClick={()=>void apply()}>{t('qualityApply')}</button>
      {!persistent && <p>{t('notSaved')}</p>}
      {blocked && <p role="alert">{t('qualityBlocked')}</p>}
    </>}
  </section>;
}
