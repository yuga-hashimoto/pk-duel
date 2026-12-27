import {expect,it} from 'vitest';
import {STARTERS} from '../core/cards';
import type {Scenario} from './scenarios';
import {keyForPractice,keyForTour,describePracticeRecord,repeatPracticeRecord,practiceHistory} from './practiceRecord';

const keeper:Scenario={manualRecord:true,human:'keeper',view:'keeper',shooter:'aoi',keeper:STARTERS.keeper,difficulty:'pro',patch:{feintRate:1.5},scale:.75,marks:'shooter',gaze:true,technique:'curl',cpuRunUp:'hop',readDrill:true,choose:true};
const shooter:Scenario={manualRecord:true,human:'shooter',view:'shooter',shooter:STARTERS.takers[0]!,keeper:'silva',difficulty:'world',patch:{feintRate:0},scale:1,marks:null,gaze:false,targetTour:true,choose:true};
const current={squad:STARTERS,foot:'right' as const,aid:'auto' as const};
const keepKey=keyForPractice(keeper,keeper.shooter,keeper.keeper,'right','auto')!;
const tourKey=keyForTour(shooter,shooter.shooter,shooter.keeper,'right','auto')!;

it('decodes only valid stored records and separates role history without comparing unlike metrics',()=>{
  const history=[{key:tourKey,best:7},{key:keepKey,best:4},{key:'[]',best:8},{key:tourKey,best:2}];
  expect(practiceHistory(history,'keeper').map(r=>r.best)).toEqual([4]);
  expect(practiceHistory(history,'shooter').map(r=>r.best)).toEqual([7]);
  expect(describePracticeRecord({key:keepKey,best:0})).toBeNull();
  expect(describePracticeRecord({key:tourKey,best:7})).toMatchObject({role:'shooter',objective:'tour',best:7,difficulty:'world',speed:1});
});
it('reconstructs exactly the original fresh practice and tour conditions for the current squad',()=>{
  const keep=describePracticeRecord({key:keepKey,best:4})!;
  const s=repeatPracticeRecord(keep,current)!;
  expect(s).toMatchObject({human:'keeper',manualRecord:true,shooter:'aoi',keeper:STARTERS.keeper,readDrill:true,technique:'curl',cpuRunUp:'hop',scale:.75});
  expect(keyForPractice(s,s.shooter,s.keeper,'right','auto')).toBe(keepKey);
  const tour=repeatPracticeRecord(describePracticeRecord({key:tourKey,best:7})!,current)!;
  expect(tour.targetTour).toBe(true);expect(keyForTour(tour,tour.shooter,tour.keeper,'right','auto')).toBe(tourKey);
});
it('never silently changes a card, rival, kicking foot or slow-motion preference to repeat a record',()=>{
  const keep=describePracticeRecord({key:keepKey,best:4})!;
  expect(repeatPracticeRecord(keep,{...current,foot:'left'})).toBeNull();
  expect(repeatPracticeRecord(keep,{...current,aid:'off'})).toBeNull();
  expect(repeatPracticeRecord(keep,{...current,squad:{...STARTERS,keeper:'silva'}})).toBeNull();
  expect(repeatPracticeRecord(keep,{...current,squad:{...STARTERS,takers:['aoi',...STARTERS.takers.slice(1)]}})).toBeNull();
  const unknown=keyForPractice({...keeper,shooter:'missing-card'},'missing-card',keeper.keeper,'right','auto')!;
  expect(repeatPracticeRecord(describePracticeRecord({key:unknown,best:5})!,current)).toBeNull();
});

it('repeats the distinct bait record with the original training rules and not a save drill',()=>{
  const bait:Scenario={...keeper,readDrill:false,baitDrill:true,patch:{feintRate:1.5,bait:5,punish:0}};
  const key=keyForPractice(bait,bait.shooter,bait.keeper,'right','auto')!;
  expect(key).not.toBeNull();const detail=describePracticeRecord({key,best:2})!;
  expect(detail.objective).toBe('bait');
  const retry=repeatPracticeRecord(detail,current)!;
  expect(retry).toMatchObject({baitDrill:true,patch:{feintRate:1.5,bait:5,punish:0},technique:'curl',cpuRunUp:'hop',manualRecord:true});
  expect(retry.readDrill).toBeUndefined();expect(keyForPractice(retry,retry.shooter,retry.keeper,'right','auto')).toBe(key);
});
