// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyHud, useGame } from '../app/store';
import type { GameController } from '../app/controller';
import { Ctl } from './hooks';
import { TutorialCard } from './Hud';

describe('interactive tutorial feedback',()=>{
  let root:Root, host:HTMLDivElement;
  const retry=vi.fn(), review=vi.fn(), next=vi.fn(), quit=vi.fn();
  const ctl={tutorialRetry:retry,tutorialReview:review,tutorialNext:next,tutorialExit:quit} as unknown as GameController;
  const buttons=()=>Array.from(host.querySelectorAll('button'));
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();
    useGame.getState().set({lang:'ja',paused:false,hud:{...emptyHud,mode:'tutorial',role:'keeper',tutorial:{course:'first',step:1,done:false,watch:false},outcome:'goal'}});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><TutorialCard/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
  it('lets the player review and retry a failed attempt rather than auto reroll',()=>{
    expect(buttons().map(b=>b.textContent)).toEqual(['同じ条件で再挑戦','見返す','スキップ']);
    act(()=>buttons()[0]!.click());expect(retry).toHaveBeenCalledOnce();
    act(()=>buttons()[1]!.click());expect(review).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });
  it('offers next after success, retaining the review and retry actions',()=>{
    act(()=>useGame.getState().patchHud({tutorial:{course:'first',step:1,done:true,watch:false},outcome:'saved'}));
    expect(buttons().map(b=>b.textContent)).toContain('同じ条件で再挑戦');
    act(()=>host.querySelector<HTMLButtonElement>('[data-primary]')!.click());
    expect(next).toHaveBeenCalledOnce();
  });
  it('offers back to the lesson list instead of moving to the next full-course step',()=>{
    act(()=>useGame.getState().patchHud({tutorial:{course:'full',step:8,done:true,watch:false,single:true},outcome:'saved'}));
    expect(host.querySelector('[data-primary]')?.textContent).toBe('戻る');
    act(()=>host.querySelector<HTMLButtonElement>('[data-primary]')!.click());
    expect(next).toHaveBeenCalledOnce();
    act(()=>buttons().at(-1)!.click());expect(quit).toHaveBeenCalledOnce();
  });
  it('does not show result actions while the replay is playing or while the kick is live',()=>{
    act(()=>useGame.getState().patchHud({replay:true}));
    expect(buttons()).toHaveLength(0);
    act(()=>useGame.getState().patchHud({replay:false,outcome:null}));
    expect(buttons().map(b=>b.textContent)).toEqual(['スキップ']);
  });
});
