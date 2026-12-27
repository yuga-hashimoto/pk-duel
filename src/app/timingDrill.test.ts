import {expect,it} from 'vitest';
import {STARTERS} from '../core/cards';
import {DEFAULT_PRACTICE,sanitizePractice} from '../storage/practiceSetup';
import {scenarioForPractice} from './practiceScenario';
import {keyForPractice,keyForTour,describePracticeRecord,repeatPracticeRecord,practiceRecordAttempt,sanitizePracticeRecords} from './practiceRecord';

const setup={...DEFAULT_PRACTICE,role:'shooter' as const,opponents:{shooter:'brandt',keeper:'vega'},targetZone:'timing' as const};
it('persists the timing objective and only applies it to a human shooter, not target or keeper objectives',()=>{
  expect(sanitizePractice(setup,'pro').targetZone).toBe('timing');
  const timing=scenarioForPractice(setup);
  expect(timing).toMatchObject({releaseDrill:true,human:'shooter',manualRecord:true});
  expect(timing.targetZone).toBeUndefined();expect(timing.targetTour).toBeUndefined();expect(timing.readDrill).toBeUndefined();
  expect(scenarioForPractice({...setup,role:'keeper',keeperObjective:'read'}).releaseDrill).toBeUndefined();
});
it('stores timing streaks apart from free shooting, placements and tours, and restores the exact objective',()=>{
  const s=scenarioForPractice(setup),shooter=STARTERS.takers[0]!,keeper='brandt';
  const timing=keyForPractice(s,shooter,keeper,'right','auto')!;
  expect(timing).not.toBe(keyForPractice(scenarioForPractice({...setup,targetZone:'free'}),shooter,keeper,'right','auto'));
  expect(timing).not.toBe(keyForPractice(scenarioForPractice({...setup,targetZone:0}),shooter,keeper,'right','auto'));
  expect(timing).not.toBe(keyForTour(scenarioForPractice({...setup,targetZone:'tour'}),shooter,keeper,'right','auto'));
  const record=practiceRecordAttempt([],null,0,timing,true);
  expect(sanitizePracticeRecords(record.records)).toEqual([{key:timing,best:1}]);
  const detail=describePracticeRecord(record.records[0]!)!;
  expect(detail.objective).toBe('timing');
  const repeated=repeatPracticeRecord(detail,{squad:STARTERS,foot:'right',aid:'auto'})!;
  expect(repeated.releaseDrill).toBe(true);
  expect(keyForPractice(repeated,shooter,keeper,'right','auto')).toBe(timing);
});
