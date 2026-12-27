// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useGame} from '../app/store';
import {DEFAULTS} from '../storage/db';
import {DailyArchiveResult} from './DailyEntry';

it('shows the saved best of the archived day, including zero, and never invents an unplayed score',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  useGame.getState().set({lang:'en',settings:{...DEFAULTS,daily:{day:100,best:4},dailyHistory:[{day:99,best:0},{day:100,best:4}]}});
  try{
    act(()=>root.render(<DailyArchiveResult day={99}/>));
    expect(host.querySelector('.daily-archive-best')?.textContent).toBe('Best score: 0/5');
    expect(host.querySelector('.daily-archive-result')?.textContent).toContain('stay unchanged');
    act(()=>root.render(<DailyArchiveResult day={98}/>));
    expect(host.querySelector('.daily-archive-best')).toBeNull();
    expect(useGame.getState().settings.dailyHistory).toEqual([{day:99,best:0},{day:100,best:4}]);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
