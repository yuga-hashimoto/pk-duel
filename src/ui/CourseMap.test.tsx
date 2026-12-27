// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect,it,vi } from 'vitest';
import { useGame } from '../app/store';
import type { KickResult } from '../core/types';
import { CourseMap } from './CourseMap';

it('renders distinct measured markers and never invents a goal-line crossing',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  useGame.getState().set({lang:'ja'});
  const result={target:{x:2,y:.8},crossing:null,keeperTarget:{x:-2,y:1},timingErrorMs:10} as unknown as KickResult;
  try {
    act(()=>root.render(<CourseMap result={result} role="keeper"/>));
    expect(el.querySelectorAll('svg [data-kind]')).toHaveLength(2);
    expect(el.querySelector('svg [data-kind=crossing]')).toBeNull();
    expect(el.textContent).toContain('ゴールライン未到達');
    expect(el.textContent).toContain('-2.00 / 0.80 m');
    expect(el.textContent).toContain('+2.00 / 1.00 m');
    expect(el.querySelector('.course-gap')).toBeNull();
    act(()=>root.render(<CourseMap result={{...result,crossing:{x:2.3,y:1.2}}} role="keeper"/>));
    expect(el.querySelectorAll('svg [data-kind]')).toHaveLength(3);
    expect(el.querySelector('.course-gap')?.textContent).toContain('0.50');
  }finally {act(()=>root.unmount());el.remove();vi.unstubAllGlobals();}
});
