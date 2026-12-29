import {createContext,useContext,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {imageShareSupported,shareScoreImage} from '../app/scoreImage';
import {linkTo} from '../app/playLink';
import {shareNativeImage} from '../app/nativeImageShare';
import {useT} from './hooks';

/** Web browsers can download blobs; native WebViews instead hand a cache URI
 * to the operating system, where the player chooses an app or save action. */
/** The link that travels with the picture, when a result has one of its own. */
export const ShareLink=createContext<string|undefined>(undefined);

export function ImageExportActions({image,actionsClass}:{image:{file:File;url:string};actionsClass?:string}){
  const t=useT(),native=Capacitor.isNativePlatform(),own=useContext(ShareLink);
  const pending=useRef(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false);
  const save=()=>{
    const link=document.createElement('a');link.href=image.url;link.download=image.file.name;
    link.style.display='none';document.body.append(link);link.click();link.remove();
  };
  const share=async()=>{
    if(pending.current)return;
    pending.current=true;setBusy(true);setBlocked(false);
    try{
      const result=await (native?shareNativeImage(image.file,own??linkTo('image')):shareScoreImage(navigator,image.file,own??linkTo('image')));
      setBlocked(result==='unavailable');
    }catch{setBlocked(true);}
    finally{pending.current=false;setBusy(false);}
  };
  const actions=<>{!native&&<button onClick={save}>{t('saveScoreImage')}</button>}
    {(native||imageShareSupported(navigator,image.file))&&<button disabled={busy} onClick={()=>void share()}>{t('shareScoreImage')}</button>}</>;
  return <>{actionsClass?<div className={actionsClass}>{actions}</div>:actions}
    {blocked&&<p role="status">{t(native?'e_bad':'scoreImageShareBlocked')}</p>}</>;
}
