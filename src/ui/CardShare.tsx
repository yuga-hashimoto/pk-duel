import {useCallback,useEffect,useRef,useState} from 'react';
import {cardImageModel,createCardImage,type CardImageModel} from '../app/cardImage';
import {ImageExportActions} from './ImageExportActions';
import {useGame} from '../app/store';
import type {Card} from '../core/cards';
import {portrait} from './Card';
import {useMenuNav,useT} from './hooks';
import './replay-still.css';

function CardImageDialog({model,onClose}:{model:CardImageModel;onClose:()=>void}){
  const t=useT(),brand=t('appName'),ref=useRef<HTMLDialogElement>(null);
  const [image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false);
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
  return <dialog ref={ref} className="replay-still-dialog card-share-dialog" aria-label={model.name} data-menu data-menu-modal
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}} onPointerDown={e=>e.stopPropagation()}>
    <header><h2>{model.name}</h2><button type="button" autoFocus data-primary onClick={onClose}>{t('close')}</button></header>
    {image?<><img src={image.url} alt={`${model.name} · ${model.role} · ${model.levelLabel}${model.max?' · MAX':''} · ${model.strengthLabel} ${model.strength}`} className="replay-still-preview"/>
      <ImageExportActions image={image} actionsClass="replay-still-actions"/></>:<p role="status">{t(failed?'rvCaptureFailed':'rvCaptureLoading')}</p>}
  </dialog>;
}

export function CardShare({card,level}:{card:Card;level:number}){
  const t=useT(),lang=useGame(s=>s.lang),[model,setModel]=useState<CardImageModel|null>(null);
  const close=useCallback(()=>setModel(null),[]);
  return <><button type="button" className="line card-share-button" onClick={()=>setModel(cardImageModel(card,level,lang))}><b>{t('shareScoreImage')}</b></button>
    {model&&<CardImageDialog model={model} onClose={close}/>}</>;
}
