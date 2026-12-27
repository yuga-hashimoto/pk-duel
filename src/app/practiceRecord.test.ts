import { expect, it } from 'vitest';
import type { Scenario } from './scenarios';
import { keyForPractice, practiceRecordAttempt, sanitizePracticeRecords, type PracticeRecords } from './practiceRecord';

const base: Scenario = {human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{feintRate:0},scale:.75,marks:'shooter',gaze:false,choose:true,manualRecord:true};
const key = (s:Partial<Scenario>={}, shooter='aoi', keeper='mizuno', foot:'right'|'left'='right', aid:'auto'|'on'|'off'='auto') => keyForPractice({...base,...s},shooter,keeper,foot,aid);
it('keeps records for distinct mechanics and actual player/opponent identities separate',()=>{
  const normal=key()!;
  for(const other of [key({difficulty:'world'}),key({scale:1}),key({marks:null}),key({patch:{feintRate:1.5}}),key({gaze:true}),key({technique:'instep'}),key({cpuRunUp:'hop'}),key({readDrill:true}),key({},'okoro'),key({},'aoi','silva'),key({},'aoi','mizuno','left'),key({},'aoi','mizuno','right','on')]) expect(other).not.toBe(normal);
  expect(key({manualRecord:undefined})).toBeNull();
  expect(key({targetTour:true})).toBeNull();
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
