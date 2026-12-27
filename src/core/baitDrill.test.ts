import {expect,it} from 'vitest';
import {baitDrillVerdict} from './baitDrill';
import type {KickResult,DecisionLog} from './types';

const attempt=(strategy:string,count:number,outcome:KickResult['outcome']='goal')=>({
  keeperFeints:{count,firstAt:count?-1:null},decisions:[{by:'shooter',strategy} as DecisionLog],outcome,
});
it('counts an actually accepted and baited CPU decision, regardless of goal or save',()=>{
  expect(baitDrillVerdict(attempt('baited',1,'goal'))).toBe('baited');
  expect(baitDrillVerdict(attempt('baited',1,'saved'))).toBe('baited');
  expect(baitDrillVerdict(attempt('baited',0,'saved'))).toBe('noFeint');
  expect(baitDrillVerdict(attempt('plan',1,'saved'))).toBe('plan');
  expect(baitDrillVerdict(attempt('punish',1,'saved'))).toBe('punish');
  expect(baitDrillVerdict({...attempt('plan',1),decisions:[]})).toBe('unknown');
});
