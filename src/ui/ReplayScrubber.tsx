import type {ReviewTimeline} from '../app/store';
import {useT} from './hooks';
import './replay-scrubber.css';

const STEPS=1000;
const STEP_SECONDS=.05;
const format=(time:number)=>Math.round(time*1000)+' ms';

/** A recording-only control: position is mapped to the real buffered interval. */
export function ReplayScrubber({timeline,seek,compact=false,label}:{timeline:ReviewTimeline;seek:(time:number)=>void;compact?:boolean;label?:string}) {
  const t=useT(),{start,end,current}=timeline;
  if(![start,end,current].every(Number.isFinite)||end<=start)return null;
  const cursor=Math.max(start,Math.min(end,current));
  // A compact drill slider uses 1% steps so keyboard/gamepad navigation is practical.
  const steps=compact?100:STEPS;
  const fraction=Math.round((cursor-start)/(end-start)*steps);
  const move=(delta:number)=>seek(Math.max(start,Math.min(end,cursor+delta)));
  const clock=label??t('rvClock');
  return <div className="replay-scrubber" data-compact={compact||undefined} role="group" aria-label={clock}>
    {!compact&&<button type="button" disabled={cursor<=start} onClick={()=>move(-STEP_SECONDS)}>−50 ms</button>}
    <input type="range" min={0} max={steps} step={1} value={fraction} aria-label={clock} aria-valuetext={format(cursor)}
      onChange={e=>{const v=Number(e.currentTarget.value);seek(v<=0?start:v>=steps?end:start+(end-start)*v/steps);}} />
    {!compact&&<button type="button" disabled={cursor>=end} onClick={()=>move(STEP_SECONDS)}>+50 ms</button>}
  </div>;
}
