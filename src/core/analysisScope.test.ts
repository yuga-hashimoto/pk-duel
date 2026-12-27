import {expect,it} from 'vitest';
import {strengths,techniqueStats,zoneStats,summarize} from './stats';
import type {KickRecord} from './types';

const kick=(p:Partial<KickRecord>={}):KickRecord=>({
  at:0,mode:'shootout',role:'keeper',difficulty:'pro',opponentId:'aoi',success:false,outcome:'goal',
  target:{x:0,y:.5},crossing:{x:0,y:.5},speed:20,keeperTarget:null,keeperCommitAt:null,
  shooterLockedAt:-.1,reactionMs:null,timingErrorMs:null,decisions:[],technique:'inside',...p,
});
it('keeper course and technique diagnosis excludes off-target and post shots without changing overall score',()=>{
  const records=[kick(),kick({outcome:'saved',success:true}),kick({outcome:'post'}),kick({outcome:'miss'})];
  expect(zoneStats(records,'keeper')[1]).toEqual({attempts:2,success:1});
  expect(techniqueStats(records,'keeper').inside).toEqual({attempts:2,success:1});
  expect(summarize(records,{role:'keeper'})).toMatchObject({kicks:4,success:1,rate:.25});
});
it('does not mistake a no-release or invalid target for a weak shooter zone or technique',()=>{
  const actual=kick({role:'shooter',outcome:'goal',success:true,timingErrorMs:0,target:{x:2.5,y:2}});
  const absent=kick({role:'shooter',outcome:'miss',timingErrorMs:null});
  const records=[actual,actual,actual,absent,absent,absent,kick({role:'shooter',timingErrorMs:NaN})];
  expect(zoneStats(records,'shooter')[5]).toEqual({attempts:3,success:3});
  expect(zoneStats(records,'shooter')[1]).toEqual({attempts:0,success:0});
  expect(strengths(records,'shooter')).toEqual({best:null,worst:null});
  expect(techniqueStats(records,'shooter').inside).toEqual({attempts:3,success:3});
  expect(summarize(records,{role:'shooter'})).toMatchObject({kicks:7,leadMs:100});
});
it('still attributes a deliberately released missed shot, and ignores invalid or absent technique names',()=>{
  const missed=kick({role:'shooter',outcome:'miss',timingErrorMs:20});
  expect(zoneStats([missed],'shooter')[1]).toEqual({attempts:1,success:0});
  expect(techniqueStats([missed,{...missed,technique:undefined},{...missed,technique:'legacy' as KickRecord['technique']}],'shooter')).toEqual({inside:{attempts:1,success:0}});
});
