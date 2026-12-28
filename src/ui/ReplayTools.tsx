import {useCallback,useEffect,useRef,useState} from 'react';
import {useGame} from '../app/store';
import {ReplayStillButton} from './ReplayStill';
import {useCtl,useMenuNav,useT} from './hooks';

/** Less-used review actions stay off the pitch until explicitly requested. */
function ReplayToolsDialog({onClose}:{onClose:()=>void}) {
  const t=useT(),ctl=useCtl(),h=useGame(s=>s.hud),ref=useRef<HTMLDialogElement>(null);
  const [stillOpen,setStillOpen]=useState(false);
  useMenuNav(!stillOpen,onClose,ref);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    return()=>{if(dialog.open&&typeof dialog.close==='function')dialog.close();};
  },[]);
  return <dialog ref={ref} className="replay-tools-dialog" aria-label={t('details')} data-menu data-menu-modal
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!stillOpen){e.preventDefault();onClose();}}}
    onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{t('details')}</h2><button type="button" data-primary autoFocus onClick={onClose}>{t('close')}</button></header>
    <div className="replay-tools-actions">
      {ctl.practiceCanLoop&&<button className="replay-runup-loop" aria-pressed={!!h.reviewLoop} onClick={()=>ctl.practiceToggleLoop()}>{t('rvLoopRunup')}</button>}
      <button aria-pressed={h.reviewMarks!==false} onClick={()=>ctl.practiceToggleMarks()}>{t('marks')} · {t(h.reviewMarks===false?'off':'on')}</button>
      <button onClick={()=>ctl.practicePlant()}>{t('rvPlant')}</button>
      <button onClick={()=>ctl.practiceSeek(0)}>{t('rvStrike')}</button>
      {h.reviewPaused&&<ReplayStillButton open={stillOpen} onOpenChange={setStillOpen}/>}
    </div>
  </dialog>;
}

export function ReplayTools() {
  const t=useT(),[open,setOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null);
  const close=useCallback(()=>{setOpen(false);requestAnimationFrame(()=>trigger.current?.focus());},[]);
  return <><button ref={trigger} className="replay-tools-open" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}>{t('details')}</button>
    {open&&<ReplayToolsDialog onClose={close}/>}
  </>;
}
