import {useCallback,useEffect,useRef,useState} from 'react';
import {ImageExportActions} from './ImageExportActions';
import {useCtl,useMenuNav,useT} from './hooks';
import './replay-still.css';

function StillDialog({onClose}:{onClose:()=>void}){
  const t=useT(),ctl=useCtl(),ref=useRef<HTMLDialogElement>(null);
  const [image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false);
  useMenuNav(true,onClose,ref);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    let live=true,url:string|null=null;
    void ctl.practiceCaptureFrame().then(file=>{
      if(!live)return;
      if(!file){setFailed(true);return;}
      url=URL.createObjectURL(file);setImage({file,url});
    }).catch(()=>{if(live)setFailed(true);});
    return()=>{
      live=false;if(url)URL.revokeObjectURL(url);
      if(dialog.open&&typeof dialog.close==='function')dialog.close();
    };
  },[ctl]);
  return <dialog ref={ref} className="replay-still-dialog" aria-label={t('rvCapture')} data-menu data-menu-modal
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}} onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{t('rvCapture')}</h2><button type="button" autoFocus data-primary onClick={onClose}>{t('close')}</button></header>
    {image?<><img src={image.url} alt={t('rvCapture')} className="replay-still-preview"/>
      <ImageExportActions image={image} actionsClass="replay-still-actions"/></>:<p role="status">{t(failed?'rvCaptureFailed':'rvCaptureLoading')}</p>}
  </dialog>;
}

export function ReplayStillButton({open,onOpenChange}:{open:boolean;onOpenChange:(value:boolean)=>void}){
  const t=useT(),close=useCallback(()=>onOpenChange(false),[onOpenChange]);
  return <><button className="replay-capture" onClick={()=>onOpenChange(true)}>{t('rvCapture')}</button>
    {open&&<StillDialog onClose={close}/>}</>;
}
