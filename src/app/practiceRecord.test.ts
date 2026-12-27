import { expect, it } from 'vitest';
import type { Scenario } from './scenarios';
import { keyForPractice, keyForTour, practiceBest, practiceRecordAttempt, sanitizePracticeRecords, beginTourLap, trackTourKick, recordTourBest, type PracticeRecords } from './practiceRecord';

const base: Scenario = {human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{feintRate:0},scale:.75,marks:'shooter',gaze:false,choose:true,manualRecord:true};
const key = (s:Partial<Scenario>={}, shooter='aoi', keeper='mizuno', foot:'right'|'left'='right', aid:'auto'|'on'|'off'='auto') => keyForPractice({...base,...s},shooter,keeper,foot,aid);
it('keeps records for distinct mechanics and actual player/opponent identities separate',()=>{
  const normal=key()!;
  for(const other of [key({difficulty:'world'}),key({scale:1}),key({marks:null}),key({patch:{feintRate:1.5}}),key({gaze:true}),key({technique:'instep'}),key({cpuRunUp:'hop'}),key({readDrill:true}),key({},'okoro'),key({},'aoi','silva'),key({},'aoi','mizuno','left'),key({},'aoi','mizuno','right','on')]) expect(other).not.toBe(normal);
  expect(key({manualRecord:undefined})).toBeNull();
  expect(key({targetTour:true})).toBeNull();
  expect(key({baitDrill:true})).toBeNull();
  expect(key({human:null})).toBeNull();
  expect(key({human:'shooter',view:'shooter',targetZone:0})).not.toBe(key({human:'shooter',view:'shooter',targetZone:1}));
});
it('records only consecutive fresh successes within the same exact conditions',()=>{
  const a=key()!, b=key({scale:1})!;
  let records:PracticeRecords=[], streak=0, previous:string|null=null;
  function attempt(k:string|null,success:boolean) {
    const r=practiceRecordAttempt(records,previous,streak,k,success);
    ({records,streak}=r); previous=k;
    return r;
  }
  expect(attempt(a,true).streak).toBe(1);
  expect(attempt(a,true).records).toEqual([{key:a,best:2}]);
  expect(attempt(null,true).streak).toBe(0); // same-seed retry is not a new read
  expect(attempt(a,true).records).toEqual([{key:a,best:2}]);
  expect(attempt(b,true).streak).toBe(1);
  expect(attempt(b,false).streak).toBe(0);
  expect(attempt(b,true).records).toEqual([{key:b,best:1},{key:a,best:2}]);
});
it('sanitizes malformed data and bounds saved record count',()=>{
  const a=key()!;
  expect(sanitizePracticeRecords([{key:a,best:3},{key:a,best:5},{key:'__proto__',best:999},{key:a,best:-1},{key:a,best:NaN},null])).toEqual([{key:a,best:5}]);
  expect(sanitizePracticeRecords(null)).toEqual([]);
  expect(sanitizePracticeRecords(Array.from({length:200},(_,i)=>({key:key({},'shooter'+i)!,best:1})))).toHaveLength(128);
});

it('uses the same tour key across all target zones, but separates conditions and single-zone streaks',()=>{
  const tour:Scenario={...base,human:'shooter',view:'shooter',marks:'keeper',targetTour:true,targetZone:0};
  const a=keyForTour(tour,'aoi','mizuno','right','auto')!;
  expect(a).not.toBeNull();expect(keyForTour({...tour,targetZone:5},'aoi','mizuno','right','auto')).toBe(a);
  expect(keyForTour({...tour,scale:1},'aoi','mizuno','right','auto')).not.toBe(a);
  expect(keyForTour({...tour,targetTour:false},'aoi','mizuno','right','auto')).toBeNull();
  expect(keyForTour({...tour,manualRecord:undefined},'aoi','mizuno','right','auto')).toBeNull();
  expect(a).not.toBe(keyForPractice({...tour,targetTour:false},'aoi','mizuno','right','auto'));
});
it('keeps the lowest completed six-zone attempt count, excluding repeated or changed-condition laps',()=>{
  const tour:Scenario={...base,human:'shooter',view:'shooter',targetTour:true};
  const a=keyForTour(tour,'aoi','mizuno','right','auto')!,b=keyForTour({...tour,scale:1},'aoi','mizuno','right','auto')!;
  const clean=trackTourKick(beginTourLap(),a,false);
  expect(clean.eligible).toBe(true);
  let records=recordTourBest([],clean,8);
  expect(practiceBest(records,a)).toBe(8);
  expect(recordTourBest(records,clean,9)).toBe(records);
  expect(recordTourBest(records,clean,5)).toBe(records);
  expect(recordTourBest(records,trackTourKick(clean,a,true),7)).toBe(records);
  expect(recordTourBest(records,trackTourKick(clean,b,false),6)).toBe(records);
  expect(trackTourKick(trackTourKick(clean,a,true),a,false).eligible).toBe(false);
  records=recordTourBest(records,trackTourKick(beginTourLap(),a,false),6);
  expect(practiceBest(records,a)).toBe(6);expect(practiceBest(records,b)).toBe(0);
  expect(practiceRecordAttempt(records,a,0,a,true).records).toBe(records);
  expect(sanitizePracticeRecords([{key:a,best:12},{key:a,best:7},{key:a,best:5},{key:key()!,best:3},{key:key()!,best:5}])).toEqual([{key:a,best:7},{key:key()!,best:5}]);
});

it('keeps manual bait streaks separate from saves and direction reads and rejects incompatible patches',()=>{
  const bait=key({baitDrill:true,patch:{bait:5,punish:0,feintRate:0}})!;
  expect(bait).not.toBeNull();expect(bait).not.toBe(key());expect(bait).not.toBe(key({readDrill:true}));
  expect(sanitizePracticeRecords([{key:bait,best:3}])).toEqual([{key:bait,best:3}]);
  expect(practiceRecordAttempt([],null,0,bait,true)).toEqual({records:[{key:bait,best:1}],streak:1});
  expect(key({baitDrill:true,patch:{bait:5,punish:1,feintRate:0}})).toBeNull();
  expect(key({baitDrill:true,readDrill:true,patch:{bait:5,punish:0,feintRate:0}})).toBeNull();
  expect(key({baitDrill:true,patch:{bait:5,punish:0,feintRate:0,feintStrength:1}})).toBeNull();
});
