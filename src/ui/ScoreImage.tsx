import { useEffect,useMemo,useState } from 'react';
import { createScoreImage,imageShareSupported,scoreImageModel,shareScoreImage,SCORE_IMAGE_SIZE } from '../app/scoreImage';
import { useT } from './hooks';
import './score-image.css';

export function ScoreImage({you,them,ownLabel,otherLabel}:{you:readonly boolean[];them:readonly boolean[];ownLabel:string;otherLabel:string}) {
  const t=useT(),[image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false),[blocked,setBlocked]=useState(false);
  const model=useMemo(()=>scoreImageModel(you,them,ownLabel,otherLabel),[you,them,ownLabel,otherLabel]),windowLabel=t('scoreImageFrom',{n:model.from+1});
  useEffect(()=>{
    let live=true,url:string|null=null;setImage(null);setFailed(false);setBlocked(false);
    void createScoreImage(model,document.title,windowLabel).then(file=>{
      if(!live)return;
      url=URL.createObjectURL(file);setImage({file,url});
    }).catch(()=>{if(live)setFailed(true);});
    return()=>{live=false;if(url)URL.revokeObjectURL(url);};
  },[model,windowLabel]);
  const save=()=>{
    if(!image)return;
    const link=document.createElement('a');link.href=image.url;link.download=image.file.name;link.style.display='none';document.body.append(link);link.click();link.remove();
  };
  const share=async()=>{
    if(!image)return;
    setBlocked((await shareScoreImage(navigator,image.file))==='unavailable');
  };
  return <section className="score-image" aria-label={t('scoreImage')}>
    {image&&<><img src={image.url} alt={t('scoreImage')} width={SCORE_IMAGE_SIZE} height={SCORE_IMAGE_SIZE}/>
      <button onClick={save}>{t('saveScoreImage')}</button>
      {imageShareSupported(navigator,image.file)&&<button onClick={()=>void share()}>{t('shareScoreImage')}</button>}
      {blocked&&<p role="status">{t('scoreImageShareBlocked')}</p>}
    </>}
    {failed&&<p role="status">{t('scoreImageError')}</p>}
  </section>;
}
