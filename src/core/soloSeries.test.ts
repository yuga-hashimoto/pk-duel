import {expect,it} from 'vitest';
import {soloLength,soloSeriesGood,SOLO_LENGTHS,switchSoloConfig} from './soloSeries';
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
