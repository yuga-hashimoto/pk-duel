import {expect,it} from 'vitest';
import {lastStroke,readFlick,type PathPoint} from './flick';

/** Reference kept intentionally simple: the previous backward scan for every sample. */
function original(path:readonly PathPoint[],u:number):readonly PathPoint[]{
  const moving=(i:number)=>{
    let j=i;while(j>0&&path[i]!.t-path[j]!.t<20)j--;
    const dt=path[i]!.t-path[j]!.t;
    return dt>0&&Math.hypot(path[i]!.x-path[j]!.x,path[i]!.y-path[j]!.y)/u/(dt/1000)>.45;
  };
  let end=path.length-1;while(end>0&&!moving(end))end--;
  while(end>0&&path[end]!.x===path[end-1]!.x&&path[end]!.y===path[end-1]!.y)end--;
  let from=end;while(from>0&&moving(from))from--;
  while(from<end-1&&path[from]!.x===path[from+1]!.x&&path[from]!.y===path[from+1]!.y)from++;
  let low=from;for(let i=from;i<=end;i++)if(path[i]!.y>=path[low]!.y)low=i;
  const far=(i:number)=>Math.hypot(path[end]!.x-path[i]!.x,path[end]!.y-path[i]!.y);
  return path.slice(far(low)>far(from)*.6?low:from,end+1);
}
it('matches the prior stroke segment on normal, repeated and non-monotonic timestamps',()=>{
  let seed=17;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  for(let n=0;n<550;n++){
    const size=2+Math.floor(rnd()*220),path:PathPoint[]=[];
    for(let i=0;i<size;i++){
      const p=path.at(-1)??{x:0,y:0,t:0};
      path.push({x:p.x+(rnd()<.4?0:(rnd()-.5)*25),y:p.y+(rnd()<.4?0:(rnd()-.5)*50),t:p.t+Math.floor(rnd()*12)-(n%3===0?4:0)});
    }
    expect(lastStroke(path,375)).toEqual(original(path,375));
  }
});
it('an unusually dense coalesced event does not repeatedly scan the same timestamp window',()=>{
  const points=Array.from({length:1600},(_,i)=>({x:100+i/10,y:700,t:20}));
  let reads=0;const path=new Proxy(points,{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(target,key,receiver);}});
  expect(readFlick(path,375,1,'right')).toBeNull();
  expect(reads).toBeLessThan(points.length*12);
});
