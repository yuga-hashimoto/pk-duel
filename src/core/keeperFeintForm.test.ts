import {expect,it} from 'vitest';
import {keeperFeintForm} from './keeperFeintForm';
import type {KickRecord,DecisionLog} from './types';

const shot=(strategy:string|null,used:boolean,patch:Partial<KickRecord>={}):KickRecord=>({
  role:'keeper',mode:'keeper',difficulty:'pro',keeperFeints:used?{count:1,firstAt:-1}:{count:0,firstAt:null},
  outcome:'goal',success:false,decisions:strategy?[{by:'shooter',strategy} as DecisionLog]:[],...patch,
} as KickRecord);

it('counts real tracked CPU keeper attempts including misses, without treating the final decision as a save',()=>{
  const records=[shot('baited',true,{outcome:'miss'}),shot('punish',true,{outcome:'saved',success:true}),
    shot('plan',true),shot(null,true),shot('plan',false),shot('baited',true,{mode:'duel'}),shot('baited',true,{mode:'practice'}),
    shot('baited',true,{difficulty:'world'}),shot('baited',true,{role:'shooter'}),shot('baited',true,{keeperFeints:undefined}),
    shot('baited',true,{keeperFeints:{count:1,firstAt:NaN}})];
  expect(keeperFeintForm(records,'pro')).toEqual({attempts:5,used:4,baited:1,punish:1,plan:1,unknown:1});
});
it('uses only the latest twenty comparable tracked kicks; zero-input and missing metadata remain distinct',()=>{
  const old=Array.from({length:10},()=>shot('baited',true));
  const recent=Array.from({length:20},()=>shot('plan',false));
  expect(keeperFeintForm([...old,...recent],'pro')).toEqual({attempts:20,used:0,baited:0,punish:0,plan:0,unknown:0});
  expect(keeperFeintForm([shot('plan',false,{keeperFeints:undefined})],'pro').attempts).toBe(0);
});
