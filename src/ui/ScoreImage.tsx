import { useCallback,useEffect,useMemo,useState } from 'react';
import { createDailyScoreImage,createSurvivalScoreImage,createSoloScoreImage,createPracticeScoreImage,createScoreImage,imageShareSupported,scoreImageModel,shareScoreImage,SCORE_IMAGE_SIZE } from '../app/scoreImage';
import { useT } from './hooks';
import type { DailyScoreModel,SurvivalScoreModel,SoloScoreModel,PracticeScoreModel } from '../app/shareScore';
import './score-image.css';

export function ScoreImage({you,them,ownLabel,otherLabel}:{you:readonly boolean[];them:readonly boolean[];ownLabel:string;otherLabel:string}) {
  const t=useT(),model=useMemo(()=>scoreImageModel(you,them,ownLabel,otherLabel),[you,them,ownLabel,otherLabel]),windowLabel=t('scoreImageFrom',{n:model.from+1});
  const generate=useCallback(()=>createScoreImage(model,document.title,windowLabel),[model,windowLabel]);
  return <GeneratedScoreImage generate={generate}/>;
}

export function DailyScoreImage({model}:{model:DailyScoreModel}) {
  const generate=useCallback(()=>createDailyScoreImage(model,document.title),[model]);
  return <GeneratedScoreImage generate={generate}/>;
}

export function SurvivalScoreImage({model}:{model:SurvivalScoreModel}){
  const generate=useCallback(()=>createSurvivalScoreImage(model,document.title),[model]);
  return <GeneratedScoreImage generate={generate}/>;
}

export function SoloScoreImage({model}:{model:SoloScoreModel}){
  const generate=useCallback(()=>createSoloScoreImage(model,document.title),[model]);
  return <GeneratedScoreImage generate={generate}/>;
}

export function PracticeScoreImage({model}:{model:PracticeScoreModel}){
  const generate=useCallback(()=>createPracticeScoreImage(model,document.title),[model]);
  return <GeneratedScoreImage generate={generate}/>;
}

function GeneratedScoreImage({generate}:{generate:()=>Promise<File>}) {
  const t=useT(),[image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false),[blocked,setBlocked]=useState(false);
  useEffect(()=>{
    let live=true,url:string|null=null;setImage(null);setFailed(false);setBlocked(false);
    void generate().then(file=>{
      if(!live)return;
      url=URL.createObjectURL(file);setImage({file,url});
    }).catch(()=>{if(live)setFailed(true);});
    return()=>{live=false;if(url)URL.revokeObjectURL(url);};
  },[generate]);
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
