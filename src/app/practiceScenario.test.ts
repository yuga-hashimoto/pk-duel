import {expect,it} from 'vitest';
import {STARTERS,cardOf,membersOf,takerProfile} from '../core/cards';
import {cpuPool} from '../core/cpu';
import {keyForPractice,keyForTour} from './practiceRecord';
import {DEFAULT_PRACTICE} from '../storage/practiceSetup';
import {sanitize} from '../storage/db';
import {lastPracticeScenario,scenarioForPractice,mixedPracticeOpponent,placementPracticeScenario,keeperTechniqueScenario,mixedPracticeRunUp} from './practiceScenario';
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

it('remembers an explicit mixed-opponent drill without inventing a fixed personal record',()=>{
  const prefs={...setup,role:'keeper' as const,opponents:{shooter:'brandt',keeper:'random'},length:5 as const};
  const saved=sanitize({practice:prefs,practiceStarted:true,practicePresets:[prefs,null,null]});
  expect(saved.practice).toEqual(prefs);expect(saved.practiceStarted).toBe(true);expect(saved.practicePresets[0]).toEqual(prefs);
  const scenario=lastPracticeScenario(true,saved.practice,STARTERS)!;
  expect(scenario).toMatchObject({human:'keeper',mixedOpponent:true,limit:5,manualRecord:true});
  expect(keyForPractice(scenario,'vega',STARTERS.keeper,'right','auto')).toBeNull();
  const tour=scenarioForPractice({...prefs,role:'shooter',opponents:{shooter:'random',keeper:'vega'},targetZone:'tour'});
  expect(tour.mixedOpponent).toBe(true);expect(keyForTour(tour,STARTERS.takers[0]!,'brandt','right','auto')).toBeNull();
  expect(scenarioForPractice({...prefs,role:'shooter'}).mixedOpponent).toBeUndefined();
});

it('draws eligible opponents for both roles from the difficulty pool without an immediate repeat',()=>{
  for(const role of ['shooter','keeper'] as const){
    const kind=role==='shooter'?'keeper':'taker',pool=cpuPool(kind,'legend',STARTERS);
    const first=mixedPracticeOpponent(role,'legend',STARTERS,null,()=>0)!;
    const next=mixedPracticeOpponent(role,'legend',STARTERS,first,()=>0)!;
    expect(pool).toContain(first);expect(pool).toContain(next);expect(next).not.toBe(first);
    expect(cardOf(next)?.kind).toBe(kind);expect(membersOf(STARTERS)).not.toContain(next);
  }
});


it('chooses eligible difficulty-matched opponents for report-based placement and shot-type workouts',()=>{
  const squad={keeper:'mizuno',takers:['aoi',...STARTERS.takers.slice(1)]};
  for(const difficulty of ['amateur','legend'] as const){
    const place=placementPracticeScenario(difficulty,5,squad)!;
    expect(place).toMatchObject({human:'shooter',shooter:'aoi',targetZone:5,returnToStats:true});
    expect(cpuPool('keeper',difficulty,squad)).toContain(place.keeper);
    expect(membersOf(squad)).not.toContain(place.keeper);
    const tech=keeperTechniqueScenario(difficulty,'instep',squad)!;
    expect(tech).toMatchObject({human:'keeper',keeper:'mizuno',technique:'instep',returnToStats:true});
    const pool=cpuPool('taker',difficulty,squad);
    expect(pool).toContain(tech.shooter);expect(membersOf(squad)).not.toContain(tech.shooter);
    const preferred=takerProfile(tech.shooter).kicks.instep??0;
    expect(preferred).toBe(Math.max(...pool.map(id=>takerProfile(id).kicks.instep??0)));
    expect(tech.manualRecord).toBeUndefined();expect(place.manualRecord).toBeUndefined();
  }
});


it('varies the CPU approach on fresh keeper kicks, keeps the preference and excludes fixed-condition records',()=>{
  const practice={...setup,role:'keeper' as const,runUp:'mixed' as const};
  const saved=sanitize({practice,practiceStarted:true,practicePresets:[practice,null,null]});
  expect(saved.practice.runUp).toBe('mixed');expect(saved.practiceStarted).toBe(true);
  const scenario=lastPracticeScenario(true,saved.practice,STARTERS)!;
  expect(scenario).toMatchObject({human:'keeper',mixedRunUp:true,manualRecord:true});
  expect(scenario.cpuRunUp).toBeUndefined();
  expect(keyForPractice(scenario,'vega',STARTERS.keeper,'right','auto')).toBeNull();
  expect(scenarioForPractice({...practice,role:'shooter'}).mixedRunUp).toBeUndefined();
  let previous=mixedPracticeRunUp(null,0);
  expect(previous).toBe('normal');
  for(let i=0;i<10;i++){
    const next=mixedPracticeRunUp(previous,i/10);
    expect(next).not.toBe(previous);previous=next;
  }
});
