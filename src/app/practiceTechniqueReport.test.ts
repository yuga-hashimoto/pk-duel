import {describe,expect,it} from 'vitest';
import {practiceKickTechnique,trialTechniqueBreakdown,type PracticeResult} from './practiceProgress';

const base:PracticeResult={attempt:1,achieved:false,outcome:'saved',scale:1};

describe('practice kick technique report',()=>{
  it('uses the actual accepted technique, not a fallback strike or a selected technique',()=>{
    expect(practiceKickTechnique('outside',true,'outside')).toEqual({playedTechnique:'outside',signatureUsed:true});
    expect(practiceKickTechnique('curl',true,'outside')).toEqual({playedTechnique:'curl',signatureUsed:false});
    expect(practiceKickTechnique('inside',false,'inside')).toEqual({playedTechnique:null,signatureUsed:false});
    expect(practiceKickTechnique(undefined,true,'inside')).toEqual({});
  });
  it('counts actual goals by accepted technique and separates no release from Inside',()=>{
    const rows:PracticeResult[]=[
      {...base,attempt:1,outcome:'goal',achieved:true,playedTechnique:'outside',signatureUsed:true},
      {...base,attempt:2,outcome:'saved',playedTechnique:'outside',signatureUsed:true},
      {...base,attempt:3,outcome:'goal',achieved:false,playedTechnique:'curl',signatureUsed:false},
      {...base,attempt:4,outcome:'miss',playedTechnique:null,signatureUsed:false},
      {...base,attempt:5,outcome:'saved',playedTechnique:'inside',signatureUsed:false},
    ];
    expect(trialTechniqueBreakdown(rows,5)).toEqual([
      {technique:'outside',signature:true,goals:1,attempts:2},
      {technique:'inside',signature:false,goals:0,attempts:1},
      {technique:'curl',signature:false,goals:1,attempts:1},
      {technique:null,signature:false,goals:0,attempts:1},
    ]);
  });
  it('never presents incomplete recent windows or legacy rows as a complete set',()=>{
    expect(trialTechniqueBreakdown([{...base,playedTechnique:'inside',signatureUsed:false}],2)).toEqual([]);
    expect(trialTechniqueBreakdown([base],1)).toEqual([]);
    expect(trialTechniqueBreakdown([],0)).toEqual([]);
  });
});
