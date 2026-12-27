// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useGame} from '../app/store';
import {createPracticeSummary} from '../app/practiceSummary';
import type {Scenario} from '../app/scenarios';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {PracticeSummaryScreen} from './PracticeSummaryScreen';

it('celebrates the training objective, repeats the final settings and offers the original match setup when applicable',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const c={startPractice:vi.fn()} as unknown as GameController;
  const s:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'brandt',difficulty:'pro',scale:.75,marks:'keeper',gaze:false,patch:{},releaseDrill:true,returnToSetup:true};
  const summary=createPracticeSummary(s,{attempts:4,successes:2,best:2,streak:1},null)!;
  useGame.getState().set({lang:'en',screen:'practiceSummary',practiceSummary:summary,opponent:'brandt'});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><PracticeSummaryScreen/></Ctl.Provider>));
    expect(host.querySelector('.practice-summary-score')?.textContent).toContain('2/4');
    expect(host.querySelector('.practice-summary')?.textContent).toContain('Within timing band');
    expect(host.querySelector('.practice-summary')?.textContent).toContain('50%');
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-repeat')!.click());
    expect(c.startPractice).toHaveBeenCalledWith(summary.scenario);
    act(()=>host.querySelector<HTMLButtonElement>('.practice-summary-back')!.click());
    expect(useGame.getState()).toMatchObject({screen:'setup',opponent:'brandt',practiceSummary:null});
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
