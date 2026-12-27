// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {DecisionReviewPanel} from './DecisionReview';
import {useGame} from '../app/store';
import type {KickResult} from '../core/types';

it('opens at the precise opponent decision and will not jump outside the recorded frame range',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
  const seek=vi.fn(),result={decisions:[{by:'shooter',lockedAt:-.3,reactionDelay:.26,newestObservation:-.57}],keeperCommitAt:-.45} as unknown as KickResult;
  useGame.getState().set({lang:'ja'});
  try{
    act(()=>root.render(<DecisionReviewPanel result={result} role="keeper" canSeek={v=>v===-.3} seek={seek}/>));
    act(()=>host.querySelector<HTMLButtonElement>('.decision-toggle')!.click());
    expect(seek).toHaveBeenCalledWith(-.3);
    expect(host.textContent).toContain('自分の操作が 150ms 先');
    expect(host.textContent).toContain('相手の最新観測: -570ms');
    expect(host.querySelectorAll<HTMLButtonElement>('.decision-jumps button')[1]!.disabled).toBe(true);
    expect(host.textContent).toContain('記録範囲外');
    act(()=>root.render(<DecisionReviewPanel result={result} role="keeper" canSeek={()=>true} seek={seek}/>));
    act(()=>host.querySelectorAll<HTMLButtonElement>('.decision-jumps button')[1]!.click());
    expect(seek).toHaveBeenLastCalledWith(-.45);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
