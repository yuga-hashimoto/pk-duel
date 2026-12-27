import {expect,it} from 'vitest';
import {traceSwipePath} from './swipeTrace';
import type {PathPoint} from '../input/flick';

const trace=(points:readonly PathPoint[])=>{
  const marks:{kind:'move'|'line';x:number;y:number}[]=[];
  const ctx={moveTo(x:number,y:number){marks.push({kind:'move',x,y});},lineTo(x:number,y:number){marks.push({kind:'line',x,y});}};
  return {drawn:traceSwipePath(ctx,points),marks};
};
it('preserves the exact ends and meaningful corners without changing the raw swipe',()=>{
  const points=[{x:0,y:0,t:0},{x:.2,y:.1,t:1},{x:10,y:0,t:2},{x:10,y:10,t:3},{x:10.1,y:10.1,t:4}];
  const copy=structuredClone(points),out=trace(points);
  expect(out.drawn).toBe(true);
  expect(out.marks).toEqual([{kind:'move',x:0,y:0},{kind:'line',x:10,y:0},{kind:'line',x:10,y:10},{kind:'line',x:10.1,y:10.1}]);
  expect(points).toEqual(copy);
  expect(trace([]).drawn).toBe(false);expect(trace(points.slice(0,1)).marks).toEqual([]);
});
it('does not submit thousands of subpixel segments, keeping each omitted sample near a drawn point',()=>{
  const points=Array.from({length:5000},(_,i)=>({x:i*.04,y:100+Math.sin(i*.005)*.2,t:i}));
  const out=trace(points);
  expect(out.marks.length).toBeLessThan(300);
  expect(out.marks.at(-1)).toMatchObject(points.map(({x,y})=>({x,y})).at(-1)!);
  let cursor=0;
  for(const p of points){
    while(cursor+1<out.marks.length&&Math.hypot(p.x-out.marks[cursor+1]!.x,p.y-out.marks[cursor+1]!.y)<Math.hypot(p.x-out.marks[cursor]!.x,p.y-out.marks[cursor]!.y))cursor++;
    expect(Math.hypot(p.x-out.marks[cursor]!.x,p.y-out.marks[cursor]!.y)).toBeLessThan(.75);
  }
});
