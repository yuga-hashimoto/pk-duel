import {expect,it} from 'vitest';
import {soloLength,soloSeriesGood,SOLO_LENGTHS,switchSoloConfig,soloRematch} from './soloSeries';
import type {KickRecord} from './types';
import {sanitize,DEFAULTS} from '../storage/db';

it('supports the quick, short and original length while rejecting invalid values',()=>{
  expect(SOLO_LENGTHS).toEqual([3,5,10]);
  for(const n of SOLO_LENGTHS)expect(soloLength(n)).toBe(n);
  for(const bad of [null,undefined,-1,0,4,10.5,'3',100,NaN])expect(soloLength(bad)).toBe(10);
});
it('migrates old settings with the original length and retains a new valid choice',()=>{
  expect(sanitize(null).soloLength).toBe(10);
  expect(sanitize({...DEFAULTS,soloLength:3}).soloLength).toBe(3);
  expect(sanitize({...DEFAULTS,soloLength:'5'}).soloLength).toBe(10);
});
it('uses the same half-or-better success threshold, not a fixed five goals',()=>{
  expect(soloSeriesGood([true,true,false])).toBe(true);
  expect(soloSeriesGood([true,false,false])).toBe(false);
  expect(soloSeriesGood([true,true,true,false,false])).toBe(true);
  expect(soloSeriesGood(Array.from({length:10},(_,i)=>i<5))).toBe(true);
  expect(soloSeriesGood([])).toBe(false);
});


it('switches only normal solo CPU series, retains difficulty and length, and never reuses an opponent of the wrong role',()=>{
  const cfg={mode:'shooter',difficulty:'pro',soloLength:3,opponent:'mizuno'} as const;
  expect(switchSoloConfig(cfg)).toEqual({mode:'keeper',difficulty:'pro',soloLength:3,opponent:null});
  expect(switchSoloConfig({...cfg,mode:'keeper',opponent:'aoi'})).toEqual({mode:'shooter',difficulty:'pro',soloLength:3,opponent:null});
  for(const special of [{mode:'shootout' as const},{daily:0},{cup:0},{survival:true},{suddenOnly:true}])expect(switchSoloConfig({...cfg,...special})).toBeNull();
});

it('builds an exact-opponent rematch from a completed normal solo series',()=>{
  const cfg={mode:'shooter',difficulty:'pro',soloLength:3,opponent:null} as const;
  const records=['brandt','silva','brandt'].map((opponentId,i)=>({role:'shooter',mode:'shooter',difficulty:'pro',opponentId,success:i!==1} as KickRecord));
  expect(soloRematch(cfg,records,[])).toEqual({opponents:['brandt','silva','brandt'],previous:2});
  expect(soloRematch({...cfg,opponent:'brandt'},records,[])).toBeNull();
  expect(soloRematch({...cfg,opponent:'brandt'},records.map(k=>({...k,opponentId:'brandt'})),[])).toEqual({opponents:['brandt','brandt','brandt'],previous:2});
});
it('does not allow incomplete, invalid, now-in-team or special-mode opponent lists',()=>{
  const cfg={mode:'keeper',difficulty:'world',soloLength:3,opponent:null} as const;
  const records=['vega','aoi','okoro'].map(opponentId=>({role:'keeper',mode:'keeper',difficulty:'world',opponentId,success:false} as KickRecord));
  expect(soloRematch(cfg,records,[])).toEqual({opponents:['vega','aoi','okoro'],previous:0});
  expect(soloRematch(cfg,records.slice(1),[])).toBeNull();
  expect(soloRematch(cfg,records,['aoi'])).toBeNull();
  for(const opponentId of ['brandt','unknown'])expect(soloRematch(cfg,[{...records[0]!,opponentId},...records.slice(1)],[])).toBeNull();
  for(const special of [{mode:'shootout' as const},{daily:0},{cup:0},{survival:true},{suddenOnly:true}])expect(soloRematch({...cfg,...special},records,[])).toBeNull();
  expect(soloRematch(cfg,[{...records[0]!,difficulty:'pro'},...records.slice(1)],[])).toBeNull();
});
