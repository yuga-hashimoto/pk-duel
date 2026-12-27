import type {ReviewTimeline} from '../app/store';
import {useT} from './hooks';
import './replay-scrubber.css';

const STEPS=1000;
const STEP_SECONDS=.05;
const format=(time:number)=>Math.round(time*1000)+' ms';

/** A recording-only control: position is mapped to the real buffered interval. */
export function ReplayScrubber({timeline,seek}:{timeline:ReviewTimeline;seek:(time:number)=>void}) {
  const t=useT(),{start,end,current}=timeline;
  if(![start,end,current].every(Number.isFinite)||end<=start)return null;
  const cursor=Math.max(start,Math.min(end,current));
  const fraction=Math.round((cursor-start)/(end-start)*STEPS);
  const move=(delta:number)=>seek(Math.max(start,Math.min(end,cursor+delta)));
  return <div className="replay-scrubber" role="group" aria-label={t('rvClock')}>
    <button type="button" disabled={cursor<=start} onClick={()=>move(-STEP_SECONDS)}>−50 ms</button>
    <input type="range" min={0} max={STEPS} step={1} value={fraction} aria-label={t('rvClock')} aria-valuetext={format(cursor)}
      onChange={e=>{const v=Number(e.currentTarget.value);seek(v<=0?start:v>=STEPS?end:start+(end-start)*v/STEPS);}} />
    <button type="button" disabled={cursor>=end} onClick={()=>move(STEP_SECONDS)}>+50 ms</button>
  </div>;
}
