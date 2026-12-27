import { useEffect,useState } from 'react';
import { offlineFilesReady } from '../app/offlineFiles';
import { useGame } from '../app/store';
import { installPrompt } from '../app/installPrompt';
import { useT } from './hooks';

export function watchInstall(): void {
  installPrompt.attach(window);
  installPrompt.watch(canInstall=>useGame.getState().set({canInstall}));
}
const native = () => 'Capacitor' in window && (window as unknown as { Capacitor: { isNativePlatform?: () => boolean } }).Capacitor.isNativePlatform?.() === true;
export const isStandalone = () => native() || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);


/** Large first-time precaches can outlast the first playable frame. Do not
 * imply that installing the icon alone made the current startup files ready. */
function OfflineFilesHint(){
  const t=useT(),[ready,setReady]=useState(false);
  const supported=import.meta.env.PROD&&import.meta.env.MODE!=='native'&&import.meta.env.MODE!=='store'
    &&!native()&&'serviceWorker' in navigator&&'caches' in window;
  useEffect(()=>{
    if(!supported)return;
    let live=true,sequence=0;const sw=navigator.serviceWorker;
    const verify=async()=>{
      if(!live)return;const run=++sequence;
      let result=false;
      try{
        const registration=await sw.getRegistration(),entry=document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
        if(registration?.active&&entry)result=await offlineFilesReady({
          controlled:!!sw.controller,scope:registration.scope,entry,
          resources:performance.getEntriesByType('resource').map(r=>r.name),cache:caches,
        });
      }catch{/* Storage may be unavailable in private mode. */}
      if(live&&run===sequence)setReady(result);
    };
    const refresh=()=>void verify();
    refresh();void sw.ready.then(refresh,()=>undefined);
    sw.addEventListener('controllerchange',refresh);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    // The page may mount between worker registration and late resource entries.
    const retry=window.setTimeout(refresh,3000);
    return ()=>{live=false;window.clearTimeout(retry);sw.removeEventListener('controllerchange',refresh);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh);};
  },[supported]);
  return supported?<p className="offline-files" data-ready={ready} role="status">{t(ready?'offlineFilesReady':'offlineFilesPending')}</p>:null;
}

export function InstallHint() {
  const t=useT(),can=useGame(s=>s.canInstall),standalone=isStandalone();
  return <>
    {!standalone&&(can?<p className="install">{t('installT')} <button onClick={()=>void installPrompt.prompt()}>{t('install')}</button></p>:ios()?<p className="install">{t('installT')} {t('installIos')}</p>:null)}
    <OfflineFilesHint/>
  </>;
}
