import {expect,it} from 'vitest';
import {summarize} from './stats';
import {IDEAL_RELEASE} from './constants';
import type {KickRecord} from './types';

const k={role:'keeper',difficulty:'pro',success:true,reactionMs:42,timingErrorMs:0} as KickRecord;
it('summarizes a large retained history without spreading every reaction onto the call stack',()=>{
  const history=Array.from({length:200_000},()=>k);
  expect(summarize(history,{role:'keeper',difficulty:'pro'})).toEqual({kicks:200_000,success:200_000,rate:1,reactionMs:42,bestReactionMs:42,leadMs:-IDEAL_RELEASE*1000});
});
it('preserves counts and independent valid reaction/timing denominators in mixed history',()=>{
  const history=[k,{...k,success:false,reactionMs:NaN,timingErrorMs:null},{...k,reactionMs:18,timingErrorMs:20},{...k,reactionMs:-5,timingErrorMs:Infinity},{...k,role:'shooter' as const,reactionMs:1},{...k,difficulty:'world' as const,reactionMs:2}];
  const result=summarize(history,{role:'keeper',difficulty:'pro'});
  expect(result).toMatchObject({kicks:4,success:3,rate:.75,reactionMs:30,bestReactionMs:18});
  expect(result.leadMs).toBeCloseTo((-IDEAL_RELEASE*1000+Math.max(0,-IDEAL_RELEASE*1000-20))/2);
  expect(summarize([])).toEqual({kicks:0,success:0,rate:null,reactionMs:null,bestReactionMs:null,leadMs:null});
});
