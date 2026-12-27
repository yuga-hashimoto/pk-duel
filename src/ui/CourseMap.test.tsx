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


it('shows the actual release lead and effective timing penalty only for shooter practice',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  useGame.getState().set({lang:'en'});
  const result={target:{x:2,y:.8},crossing:{x:2.3,y:1.2},keeperTarget:null,timingErrorMs:41} as unknown as KickResult;
  const release={beforeContactMs:59,idealBeforeContactMs:100,lateWindowMs:40,penalty:true};
  try {
    act(()=>root.render(<CourseMap result={result} role="shooter" release={release}/>));
    expect(el.querySelector('.release-analysis')?.textContent).toContain('59 ms before contact');
    expect(el.querySelector('.release-analysis')?.textContent).toContain('Ideal: 100 ms before contact');
    expect(el.querySelector('.release-analysis')?.textContent).toContain('40 ms after ideal');
    expect(el.querySelector('.release-analysis')?.textContent).toContain('Timing accuracy penalty');
    act(()=>root.render(<CourseMap result={result} role="keeper" release={release}/>));
    expect(el.querySelector('.release-analysis')).toBeNull();
    act(()=>root.render(<CourseMap result={{...result,timingErrorMs:null}} role="shooter" release={null}/>));
    expect(el.querySelector('.release-analysis')?.textContent).toContain('No release recorded');
    expect(el.querySelector('.release-analysis')?.textContent).not.toContain('59 ms');
  }finally {act(()=>root.unmount());el.remove();vi.unstubAllGlobals();}
});
