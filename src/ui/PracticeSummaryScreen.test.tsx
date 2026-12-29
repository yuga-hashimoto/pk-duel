// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {NEWCOMER,useClub} from '../app/club';
import {cardOf,MAX_LEVEL} from '../core/cards';
import {cardTrialScenario} from '../app/cardTrial';
import {useGame} from '../app/store';
import {createPracticeSummary} from '../app/practiceSummary';
import type {Scenario} from '../app/scenarios';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {PracticeSummaryScreen} from './PracticeSummaryScreen';

it('celebrates the training objective, repeats the final settings and offers the original match setup when applicable',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{},releaseDrill:true,manualRecord:true,returnToSetup:true};
  const summary=createPracticeSummary(s,{attempts:4,successes:2,best:2,streak:1},null,[{scale:.5,attempts:3,successes:2,reactionSamples:2,reactionTotalMs:500,bestReactionMs:200},{scale:.75,attempts:1,successes:0}],undefined,[{attempt:1,achieved:true,outcome:'saved',scale:.5,reactionMs:200,releaseBeforeMs:150,speedKmh:75},{attempt:2,achieved:false,outcome:'goal',scale:.5,failure:{kind:'label',key:'releasePenalty'}},{attempt:3,achieved:true,outcome:'saved',scale:.5},{attempt:4,achieved:false,outcome:'goal',scale:.75,reactionMs:null,releaseBeforeMs:null,speedKmh:50,failure:{kind:'label',key:'releasePenalty'}}],true)!;
  useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary,opponent:'brandt'});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    expect(host.querySelector('.practice-summary-score')?.textContent).toContain('2/4');
    expect(host.querySelector('.practice-new-best')?.textContent).toContain('New personal best!');
    const rows=host.querySelectorAll('.practice-pace-breakdown li');
    expect(rows).toHaveLength(2);expect(rows[0]?.textContent).toContain('50%2/367%');expect(rows[1]?.textContent).toContain('75%0/10%');
    expect(host.querySelector('.practice-clock-note')?.textContent).toContain('game clock');
    expect(rows[0]?.textContent).toContain('Avg. reaction 250ms');expect(rows[0]?.textContent).toContain('Fastest reaction 200ms');
    expect(rows[1]?.querySelector('.practice-pace-reaction')).toBeNull();
    expect(host.querySelector('.practice-summary')?.textContent).toContain('Within timing band');
    const recent=[...host.querySelectorAll<HTMLElement>('.practice-recent li')];
    expect(recent.map(el=>[el.dataset.achieved,el.dataset.outcome])).toEqual([['true','saved'],['false','goal'],['true','saved'],['false','goal']]);
    expect(recent[0]?.getAttribute('aria-label')).toContain('Within timing band 1/1');
    expect(recent[1]?.getAttribute('aria-label')).toContain('Within timing band 0/1');
    expect(host.querySelector('.practice-common-failure')?.textContent).toContain('Timing accuracy penalty');
    expect(host.querySelector('.practice-common-failure')?.textContent).toContain('2×');
    const detail=()=>host.querySelector<HTMLElement>('.practice-recent-detail')!;
    expect(detail().dataset.attempt).toBe('4');
    expect(detail().textContent).toContain('No release recorded');expect(detail().textContent).not.toContain('Reaction 0');
    expect(detail().textContent).toContain('Timing accuracy penalty');
    act(()=>recent[0]!.querySelector('button')!.click());
    expect(detail().dataset.attempt).toBe('1');
    expect(detail().textContent).toContain('Reaction 200 ms');expect(detail().textContent).toContain('150 ms before contact');expect(detail().textContent).toContain('75 km/h');
    expect(detail().textContent).toContain('Within timing band 1/1');
    expect(detail().textContent).not.toContain('Timing accuracy penalty');
    expect(recent[0]!.querySelector('button')?.getAttribute('aria-pressed')).toBe('true');
    act(()=>recent[1]!.querySelector('button')!.click());
    expect(detail().dataset.attempt).toBe('2');
    expect(detail().textContent).toContain('50%');
    expect(detail().textContent).toContain('Timing accuracy penalty');
    expect(recent[0]!.querySelector('button')?.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('.practice-summary')?.textContent).toContain('50%');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-repeat')!.click());
    expect(c.startPractice).toHaveBeenCalledWith(summary.scenario);
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-back')!.click());
    expect(useGame.getState()).toMatchObject({screen:'setup',opponent:'brandt',practiceSummary:null});
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('returns a report drill to the same goalkeeper statistics tab after its summary',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:.75,marks:'shooter',gaze:false,patch:{},returnToStats:true};
  useGame.getState().set({lang:'en',screen:'practiceSummary',statsRole:'shooter',practiceSummary:createPracticeSummary(s,{attempts:1,successes:1,best:1,streak:1},null)});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    expect(host.querySelector('.practice-summary-back')?.textContent).toContain('Records');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-back')!.click());
    expect(useGame.getState()).toMatchObject({screen:'stats',statsRole:'keeper',practiceSummary:null});
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('shows only a comparable previous set and passes the fresh reference when repeating',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{},manualRecord:true,limit:5};
  const summary=createPracticeSummary(s,{attempts:5,successes:4,best:3,streak:1},null,[],{track:{key:'same',eligible:true},prior:{key:'same',attempts:5,successes:2}})!;
  useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    expect(host.querySelector('.practice-set-comparison')?.textContent).toContain('Previous 2/5 → 4/5');
    expect(host.querySelector('.practice-new-best')).toBeNull();
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-repeat')!.click());
    expect(c.startPractice).toHaveBeenCalledWith(summary.scenario,null,summary.reference);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('returns a review practice summary to the preserved match result',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const returnToResult=vi.fn(),c={startPractice:vi.fn(),canReturnToResult:true,returnToResult} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:1,marks:'shooter',gaze:false,patch:{},returnToResult:true};
  useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:createPracticeSummary(s,{attempts:1,successes:1,best:1,streak:1},null)});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    expect(host.querySelector('.practice-summary-back')?.textContent).toBe('Back · Result');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-back')!.click());
    expect(returnToResult).toHaveBeenCalledTimes(1);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});


it('shows actual on-target save rate and no-goal rate separately from the bait objective',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:.75,marks:'shooter',gaze:false,patch:{},baitDrill:true};
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const render=(saves:number,goals:number,offTarget:number)=>{
    const attempts=saves+goals+offTarget;
    const summary=createPracticeSummary(s,{attempts,successes:1,best:1,streak:0},null,[{scale:.75,attempts,successes:1,keeperOutcomes:{saves,goals,offTarget}}])!;
    act(()=>{useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>);});
  };
  try{
    render(2,1,2);
    expect(host.querySelector('.practice-summary-score b')?.textContent).toBe('1/5');
    expect(host.querySelector('[data-keeper-stat="on-target"] strong')?.textContent).toBe('67% · 2/3');
    expect(host.querySelector('[data-keeper-stat="no-goal"] strong')?.textContent).toBe('80% · 4/5');
    render(0,0,3);
    expect(host.querySelector('[data-keeper-stat="on-target"] strong')?.textContent).toBe('– · 0/0');
    expect(host.querySelector('[data-keeper-stat="no-goal"] strong')?.textContent).toBe('100% · 3/3');
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});


it('displays actual run-up results by pace and starts a focused follow-up without changing the mixed settings',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const startPractice=vi.fn(),c={focusPracticeFromSummary:startPractice} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:1,marks:'shooter',gaze:false,patch:{},mixedRunUp:true,manualRecord:true,readDrill:true};
  const summary=createPracticeSummary(s,{attempts:5,successes:2,best:1,streak:0},null,[],undefined,[],false,[
    {runUp:'hop',scale:.5,attempts:2,successes:2},{runUp:'hop',scale:1,attempts:2,successes:0},{runUp:'stop',scale:1,attempts:1,successes:0}
  ])!;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    const row=host.querySelector('[data-run-up="hop"][data-pace="1"]')!;
    expect(row.textContent).toContain('Hop');expect(row.textContent).toContain('100%');expect(row.textContent).toContain('0/2');
    expect(host.querySelector('[data-run-up="hop"][data-pace="0.5"]')?.textContent).toContain('2/2');
    act(()=>row.querySelector('button')!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({cpuRunUp:'hop',scale:1,readDrill:true}));
    expect(startPractice.mock.calls[0]![0].mixedRunUp).toBeUndefined();expect(startPractice.mock.calls[0]![0].manualRecord).toBeUndefined();
    expect(useGame.getState().practiceSummary?.scenario.mixedRunUp).toBe(true);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});


it('shows opponent-specific counts from mixed practice and offers a focus drill without changing the saved preset',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const focusPracticeFromSummary=vi.fn(),c={focusPracticeFromSummary} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:1,marks:'shooter',gaze:false,patch:{},mixedOpponent:true,manualRecord:true};
  const summary=createPracticeSummary(s,{attempts:5,successes:2,best:1,streak:0},null,[],undefined,[],false,[],[
    {opponentId:'aoi',scale:.5,attempts:2,successes:2},{opponentId:'aoi',scale:1,attempts:2,successes:0},{opponentId:'vega',scale:1,attempts:1,successes:0}
  ])!;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    useClub.getState().set({profile:NEWCOMER});
    useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    const row=host.querySelector('[data-practice-rival="aoi"][data-pace="1"]')!;
    expect(row.textContent).toContain(cardOf('aoi')!.profile.name.en);expect(row.textContent).toContain('0/2');expect(row.textContent).toContain('100%');
    act(()=>row.querySelector('button')!.click());
    expect(focusPracticeFromSummary).toHaveBeenCalledWith(expect.objectContaining({shooter:'aoi',scale:1}));
    expect(focusPracticeFromSummary.mock.calls[0]![0].mixedOpponent).toBeUndefined();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});


it('offers targeted timing practice from repeated observed timing misses and keeps the original summary',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const focusPracticeFromSummary=vi.fn(),c={focusPracticeFromSummary} as unknown as GameController;
  const s:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{},manualRecord:true};
  const summary=createPracticeSummary(s,{attempts:3,successes:0,best:0,streak:0},null,[],undefined,[
    {attempt:1,achieved:false,outcome:'miss',scale:.75,failure:{kind:'reason',key:'releasedLate'}},
    {attempt:2,achieved:false,outcome:'miss',scale:.75,failure:{kind:'reason',key:'releasedLate'}},
    {attempt:3,achieved:false,outcome:'saved',scale:.75,failure:{kind:'reason',key:'keeperRead'}}
  ])!;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    const button=host.querySelector<HTMLButtonElement>('.practice-remedial-drill')!;
    expect(button.textContent).toContain('Release timing');
    act(()=>button.click());
    expect(focusPracticeFromSummary).toHaveBeenCalledWith(expect.objectContaining({human:'shooter',releaseDrill:true,scale:.75}));
    expect(useGame.getState().practiceSummary).toBe(summary);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});


it('shows sharing only for a fully retained single-pace practice session and delays image creation until requested',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',difficulty:'pro',scale:.75,marks:'shooter',gaze:false,patch:{},readDrill:true};
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const render=(scale:number)=>{
    const summary=createPracticeSummary(s,{attempts:2,successes:1,best:1,streak:0},null,[],undefined,[
      {attempt:1,achieved:true,outcome:'goal',scale:.75},
      {attempt:2,achieved:false,outcome:'saved',scale}
    ])!;
    act(()=>{useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary});root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>);});
  };
  try{
    render(.75);
    expect(host.querySelector('.practice-clock-note')).toBeNull();
    expect(host.querySelector('.practice-share-toggle')).not.toBeNull();expect(host.querySelector('.score-image')).toBeNull();
    render(1);expect(host.querySelector('.practice-share-toggle')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('shows actual card-trial goals per technique, and never calls a no-release fallback an Inside kick',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'shooter',view:'shooter',shooter:'sofia_vale',keeper:'brandt',difficulty:'pro',scale:1,marks:null,gaze:false,patch:{},choose:true,trialCard:{id:'sofia_vale',level:1,preview:true},limit:5};
  const rows=[
    {attempt:1,achieved:true,outcome:'goal' as const,scale:1,playedTechnique:'outside' as const,signatureUsed:true},
    {attempt:2,achieved:false,outcome:'saved' as const,scale:1,playedTechnique:'outside' as const,signatureUsed:true},
    {attempt:3,achieved:false,outcome:'miss' as const,scale:1,playedTechnique:null,signatureUsed:false},
  ];
  const progress={attempts:3,successes:1,best:1,streak:0};
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const render=(scenario:Scenario)=>act(()=>{
    useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:createPracticeSummary(scenario,progress,null,[],undefined,rows)});
    root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>);
  });
  try{
    render(s);
    const report=host.querySelector('.trial-technique-breakdown')!;
    expect(report).not.toBeNull();
    expect(report.querySelector('[data-technique="outside"]')?.textContent).toContain('1/2');
    expect(report.querySelector('[data-technique="outside"]')?.textContent).toContain('Signature kick');
    expect(report.querySelector('[data-technique="none"]')?.textContent).toContain('0/1');
    expect(report.querySelector('[data-technique="inside"]')).toBeNull();
    const detail=()=>host.querySelector('.practice-recent-detail')!;
    expect(detail().querySelector('.practice-recent-technique')?.textContent).toContain('No release recorded');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-recent li:first-child button')!.click());
    expect(detail().querySelector('.practice-recent-technique')?.textContent).toContain('Signature kick');
    render({...s,trialCard:undefined});
    expect(host.querySelector('.trial-technique-breakdown')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('offers the other trial level immediately after a completed owned-card set, not a partial or nested trial',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const old=useClub.getState().profile,profile={...NEWCOMER,owned:{...NEWCOMER.owned,aoi:3}};
  const switchCardTrialLevel=vi.fn(),c={switchCardTrialLevel} as unknown as GameController;
  const normal=cardTrialScenario('aoi',profile,'pro')!,max=cardTrialScenario('aoi',profile,'pro',undefined,undefined,true)!;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const render=(s:Scenario,attempts=5)=>act(()=>{useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:createPracticeSummary(s,{attempts,successes:2,best:2,streak:0},null)});root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>);});
  const button=()=>host.querySelector<HTMLButtonElement>('.practice-trial-switch');
  try{
    useClub.getState().set({profile});
    render(normal);expect(button()?.textContent).toContain('MAX level preview');
    act(()=>button()!.click());expect(switchCardTrialLevel).toHaveBeenCalledOnce();
    render(max);expect(button()?.textContent).toContain('Test this player');expect(button()?.textContent).toContain('Lv.3');expect(button()?.textContent).not.toContain('MAX level preview');
    render(normal,4);expect(button()).toBeNull();
    render({...max,returnToPracticeSummary:true});expect(button()).toBeNull();
    act(()=>useClub.getState().set({profile:{...profile,owned:{...profile.owned,aoi:MAX_LEVEL}}}));
    render(max);expect(button()).toBeNull();
  }finally{act(()=>root.unmount());host.remove();useClub.getState().set({profile:old});vi.unstubAllGlobals();}
});
