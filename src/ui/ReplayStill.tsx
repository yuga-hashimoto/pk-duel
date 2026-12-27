import {useCallback,useEffect,useRef,useState} from 'react';
import {imageShareSupported,shareScoreImage} from '../app/scoreImage';
import {useCtl,useMenuNav,useT} from './hooks';
import './replay-still.css';

function StillDialog({onClose}:{onClose:()=>void}){
  const t=useT(),ctl=useCtl(),ref=useRef<HTMLDialogElement>(null);
  const [image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false),[blocked,setBlocked]=useState(false);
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
  const save=()=>{
    if(!image)return;
    const link=document.createElement('a');link.href=image.url;link.download=image.file.name;
    link.style.display='none';document.body.append(link);link.click();link.remove();
  };
  const share=async()=>{
    if(!image)return;
    setBlocked((await shareScoreImage(navigator,image.file))==='unavailable');
  };
  return <dialog ref={ref} className="replay-still-dialog" aria-label={t('rvCapture')} data-menu data-menu-modal
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}} onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{t('rvCapture')}</h2><button type="button" autoFocus data-primary onClick={onClose}>{t('close')}</button></header>
    {image?<><img src={image.url} alt={t('rvCapture')} className="replay-still-preview"/>
      <div className="replay-still-actions"><button onClick={save}>{t('saveScoreImage')}</button>
        {imageShareSupported(navigator,image.file)&&<button onClick={()=>void share()}>{t('shareScoreImage')}</button>}
      </div>{blocked&&<p role="status">{t('scoreImageShareBlocked')}</p>}</>:<p role="status">{t(failed?'rvCaptureFailed':'rvCaptureLoading')}</p>}
  </dialog>;
}

export function ReplayStillButton({open,onOpenChange}:{open:boolean;onOpenChange:(value:boolean)=>void}){
  const t=useT(),close=useCallback(()=>onOpenChange(false),[onOpenChange]);
  return <><button className="replay-capture" onClick={()=>onOpenChange(true)}>{t('rvCapture')}</button>
    {open&&<StillDialog onClose={close}/>}</>;
}
