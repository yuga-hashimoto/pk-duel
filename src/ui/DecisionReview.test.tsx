// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {DecisionReviewPanel,decisionBodyLimit} from './DecisionReview';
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
    expect(host.querySelector('.decision-review')?.getAttribute('data-expanded')).toBe('true');
    expect(host.textContent).toContain('自分の操作が 150ms 先');
    expect(host.textContent).toContain('相手の最新観測: -570ms');
    expect(host.querySelectorAll<HTMLButtonElement>('.decision-jumps button')[1]!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('.decision-observed')?.disabled).toBe(true);
    expect(host.textContent).toContain('記録範囲外');
    act(()=>root.render(<DecisionReviewPanel result={result} role="keeper" canSeek={()=>true} seek={seek}/>));
    act(()=>host.querySelectorAll<HTMLButtonElement>('.decision-jumps button')[1]!.click());
    expect(seek).toHaveBeenLastCalledWith(-.45);
    const observed=host.querySelector<HTMLButtonElement>('.decision-observed')!;
    expect(observed.disabled).toBe(false);act(()=>observed.click());expect(seek).toHaveBeenLastCalledWith(-.57);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('shows accepted fake timing and lets the keeper jump to it without calling a conceded goal a save',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
  const seek=vi.fn(),result={outcome:'goal',decisions:[{by:'shooter',lockedAt:-.3,reactionDelay:.26,newestObservation:-.57,strategy:'baited'}],keeperCommitAt:-.45,keeperFeints:{count:1,firstAt:-1}} as unknown as KickResult;
  useGame.getState().set({lang:'en'});
  try{
    act(()=>root.render(<DecisionReviewPanel result={result} role="keeper" canSeek={()=>true} seek={seek}/>));
    act(()=>host.querySelector<HTMLButtonElement>('.decision-toggle')!.click());
    const button=host.querySelector<HTMLButtonElement>('.decision-feint')!;
    expect(button?.textContent).toContain('First accepted feint');
    expect(host.querySelector('.decision-feint-strategy')?.textContent).toContain('Reacted to the feint');
    act(()=>button.click());expect(seek).toHaveBeenLastCalledWith(-1);
    act(()=>root.render(<DecisionReviewPanel result={result} role="keeper" canSeek={v=>v===-.3} seek={seek}/>));
    expect(host.querySelector<HTMLButtonElement>('.decision-feint')?.disabled).toBe(true);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('fits the decision panel above the controls when space permits and keeps a scrollable fallback otherwise',()=>{
  expect(decisionBodyLimit(100,350)).toBe(242);
  expect(decisionBodyLimit(100,150)).toBe(120);
  expect(decisionBodyLimit(100,90)).toBe(120);
});
