import {useCallback,useEffect,useRef,useState} from 'react';
import {cardImageModel,createCardImage,type CardImageModel} from '../app/cardImage';
import {imageShareSupported,shareScoreImage} from '../app/scoreImage';
import {useGame} from '../app/store';
import type {Card} from '../core/cards';
import {portrait} from './Card';
import {useMenuNav,useT} from './hooks';
import './replay-still.css';

function CardImageDialog({model,onClose}:{model:CardImageModel;onClose:()=>void}){
  const t=useT(),brand=t('appName'),ref=useRef<HTMLDialogElement>(null);
  const [image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false),[blocked,setBlocked]=useState(false);
  useMenuNav(true,onClose,ref);
  useEffect(()=>{
    const dialog=ref.current;if(!dialog)return;
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    let live=true,url:string|null=null;
    void createCardImage(model,brand,portrait(model.id)).then(file=>{
      if(!live)return;
      url=URL.createObjectURL(file);setImage({file,url});
    }).catch(()=>{if(live)setFailed(true);});
    return()=>{live=false;if(url)URL.revokeObjectURL(url);if(dialog.open&&typeof dialog.close==='function')dialog.close();};
  },[model,brand]);
  const save=()=>{
    if(!image)return;
    const link=document.createElement('a');link.href=image.url;link.download=image.file.name;
    link.style.display='none';document.body.append(link);link.click();link.remove();
  };
  const share=async()=>{if(image)setBlocked((await shareScoreImage(navigator,image.file))==='unavailable');};
  return <dialog ref={ref} className="replay-still-dialog card-share-dialog" aria-label={model.name} data-menu data-menu-modal
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}} onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{model.name}</h2><button type="button" autoFocus data-primary onClick={onClose}>{t('close')}</button></header>
    {image?<><img src={image.url} alt={`${model.name} · ${model.role} · ${model.levelLabel}${model.max?' · MAX':''} · ${model.strengthLabel} ${model.strength}`} className="replay-still-preview"/>
      <div className="replay-still-actions"><button onClick={save}>{t('saveScoreImage')}</button>
      {imageShareSupported(navigator,image.file)&&<button onClick={()=>void share()}>{t('shareScoreImage')}</button>}</div>
      {blocked&&<p role="status">{t('scoreImageShareBlocked')}</p>}</>:<p role="status">{t(failed?'rvCaptureFailed':'rvCaptureLoading')}</p>}
  </dialog>;
}

export function CardShare({card,level}:{card:Card;level:number}){
  const t=useT(),lang=useGame(s=>s.lang),[model,setModel]=useState<CardImageModel|null>(null);
  const close=useCallback(()=>setModel(null),[]);
  return <><button type="button" className="line card-share-button" onClick={()=>setModel(cardImageModel(card,level,lang))}><b>{t('shareScoreImage')}</b></button>
    {model&&<CardImageDialog model={model} onClose={close}/>}</>;
}
