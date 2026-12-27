import {expect,it} from 'vitest';
import {STARTERS} from '../core/cards';
import {DEFAULT_PRACTICE} from '../storage/practiceSetup';
import {sanitize} from '../storage/db';
import {lastPracticeScenario,scenarioForPractice} from './practiceScenario';
const setup={...DEFAULT_PRACTICE,opponents:{shooter:'brandt',keeper:'vega'}};
it('builds a keeper drill from the saved settings, preserving the CPU style and read objective',()=>{
  expect(scenarioForPractice({...setup,role:'keeper',technique:'curl',runUp:'hop',keeperObjective:'read',targetZone:'tour'})).toMatchObject({manualRecord:true,human:'keeper',shooter:'vega',keeper:'brandt',technique:'curl',cpuRunUp:'hop',readDrill:true,scale:.75,marks:'shooter',patch:{feintRate:0}});
  expect(scenarioForPractice({...setup,role:'keeper',targetZone:'tour'}).targetTour).toBeUndefined();
});
it('builds a shooter tour without leaking keeper-only filters',()=>{
  const scenario=scenarioForPractice({...setup,role:'shooter',targetZone:'tour',technique:'curl',runUp:'hop',feints:'on',marks:'off'});
  expect(scenario).toMatchObject({human:'shooter',keeper:'brandt',targetTour:true,marks:null,gaze:false,patch:{feintRate:1.5}});
  expect(scenario.technique).toBeUndefined();expect(scenario.cpuRunUp).toBeUndefined();expect(scenario.readDrill).toBeUndefined();
});
it('only repeats an explicitly started manual setup with the active opponent still eligible',()=>{
  expect(lastPracticeScenario(false,setup,STARTERS)).toBeNull();
  expect(lastPracticeScenario(true,setup,STARTERS)?.shooter).toBe('vega');
  expect(lastPracticeScenario(true,{...setup,opponents:{...setup.opponents,keeper:STARTERS.takers[0]!}},STARTERS)).toBeNull();
  expect(lastPracticeScenario(true,{...setup,role:'shooter',opponents:{...setup.opponents,shooter:STARTERS.keeper}},STARTERS)).toBeNull();
});
it('old or incomplete saved settings never fabricate a last-started marker',()=>{
  expect(sanitize({practice:setup}).practiceStarted).toBe(false);
  expect(sanitize({practice:setup,practiceStarted:true}).practiceStarted).toBe(true);
  expect(sanitize({practice:{role:'keeper'},practiceStarted:true}).practiceStarted).toBe(false);
});

it('only applies a finite kick limit to non-tour manual sessions',()=>{
  expect(scenarioForPractice({...setup,length:5,role:'keeper'}).limit).toBe(5);
  expect(scenarioForPractice({...setup,length:10,role:'shooter',targetZone:'timing'}).limit).toBe(10);
  expect(scenarioForPractice({...setup,length:10,role:'shooter',targetZone:'tour'}).limit).toBeUndefined();
  expect(scenarioForPractice({...setup,length:0}).limit).toBeUndefined();
});

it('exposes a distinct keeper bait objective without leaking the training patch into normal save or shooter drills',()=>{
  const bait={...setup,role:'keeper',keeperObjective:'bait',length:5,technique:'curl',runUp:'hop'} as const;
  const scenario=scenarioForPractice(bait);
  expect(scenario).toMatchObject({manualRecord:true,baitDrill:true,limit:5,technique:'curl',cpuRunUp:'hop',patch:{bait:5,punish:0}});
  expect(scenario.readDrill).toBeUndefined();
  expect(lastPracticeScenario(true,bait,STARTERS)).toEqual(scenario);
  for(const other of [scenarioForPractice({...bait,keeperObjective:'save'}),scenarioForPractice({...bait,role:'shooter'})]){
    expect(other.baitDrill).toBeUndefined();expect(other.patch.bait).toBeUndefined();expect(other.patch.punish).toBeUndefined();
  }
});
