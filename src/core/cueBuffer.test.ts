import {expect,it,vi} from 'vitest';
import {CueBuffer} from './ai/perception';
import type {KeeperCues} from './types';

const cue=(n:number):KeeperCues=>({weightShift:n,hipDrop:0,pushLegLoad:0,shoulderLean:0,gazeYaw:0,armSpread:0,stepPhase:0,footTurn:0});
it('keeps the exact delayed lookup and snapshot order through repeated circular wraps without shifting the array',()=>{
  const delay=.18,buffer=new CueBuffer<KeeperCues>(delay),reference:{t:number;cues:KeeperCues}[]=[];
  const frames=(buffer as unknown as {frames:unknown[]}).frames;
  const shifted=vi.spyOn(frames,'shift');let newest=-Infinity;
  for(let i=0;i<1000;i++){
    const t=Math.floor(i/2)/120,input=cue(i);
    buffer.push(t,input);reference.push({t,cues:{...input}});if(reference.length>120)reference.shift();
    input.weightShift=-999;
    for(const now of [t,t-.05,t+.25,t-3]){
      const expected=[...reference].reverse().find(f=>f.t<=now-delay+1e-9)??null;
      if(expected)newest=Math.max(newest,expected.t);
      expect(buffer.at(now)).toEqual(expected);expect(buffer.newest).toBe(newest);
    }
  }
  expect(frames).toHaveLength(120);expect(shifted).not.toHaveBeenCalled();
});
