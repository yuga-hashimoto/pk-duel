import {describe,expect,it} from 'vitest';
import {recommendQuality} from './quality';

describe('graphics advice from measured gameplay',()=>{
  it('suggests one lower tier only after enough slow live-play samples',()=>{
    const slow={fps:36,p95Ms:40,samples:180};
    expect(recommendQuality('high',slow)).toBe('medium');
    expect(recommendQuality('medium',slow)).toBe('low');
    expect(recommendQuality('low',slow)).toBeNull();
  });
  it('does not make suggestions from a short sample, good performance or invalid metrics',()=>{
    expect(recommendQuality('high',{fps:36,p95Ms:40,samples:119})).toBeNull();
    expect(recommendQuality('high',{fps:48,p95Ms:40,samples:240})).toBeNull();
    expect(recommendQuality('high',{fps:36,p95Ms:22,samples:240})).toBeNull();
    expect(recommendQuality('high',{fps:NaN,p95Ms:40,samples:240})).toBeNull();
    expect(recommendQuality('high',null)).toBeNull();
  });
});
