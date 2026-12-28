import { useCallback,useEffect,useMemo,useState } from 'react';
import { createDailyScoreImage,createSurvivalScoreImage,createSoloScoreImage,createPracticeScoreImage,createScoreImage,scoreImageModel,SCORE_IMAGE_SIZE } from '../app/scoreImage';
import { useT } from './hooks';
import { ImageExportActions } from './ImageExportActions';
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
  const t=useT(),[image,setImage]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false);
  useEffect(()=>{
    let live=true,url:string|null=null;setImage(null);setFailed(false);
    void generate().then(file=>{
      if(!live)return;
      url=URL.createObjectURL(file);setImage({file,url});
    }).catch(()=>{if(live)setFailed(true);});
    return()=>{live=false;if(url)URL.revokeObjectURL(url);};
  },[generate]);
  return <section className="score-image" aria-label={t('scoreImage')}>
    {image&&<><img src={image.url} alt={t('scoreImage')} width={SCORE_IMAGE_SIZE} height={SCORE_IMAGE_SIZE}/>
      <ImageExportActions image={image}/>
    </>}
    {failed&&<p role="status">{t('scoreImageError')}</p>}
  </section>;
}
