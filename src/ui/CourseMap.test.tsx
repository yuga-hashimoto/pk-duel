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
    expect(el.querySelector('.course-dive-gap')?.textContent).toContain('4.00 m');
    expect(el.querySelector('svg [data-dive-aim-line]')).not.toBeNull();
    act(()=>root.render(<CourseMap result={{...result,crossing:{x:2.3,y:1.2}}} role="keeper"/>));
    expect(el.querySelectorAll('svg [data-kind]')).toHaveLength(3);
    expect(el.querySelector('.course-gap')?.textContent).toContain('0.50');
    act(()=>root.render(<CourseMap result={{...result,keeperTarget:null}} role="keeper"/>));
    expect(el.querySelector('.course-dive-gap')).toBeNull();
    expect(el.querySelector('svg [data-dive-aim-line]')).toBeNull();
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

it('maps all target areas to the actual classification geometry and marks only goals in the selected zone',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  useGame.getState().set({lang:'en'});
  const base={outcome:'goal',target:{x:-2,y:.8},crossing:{x:0,y:1.17},keeperTarget:null,timingErrorMs:0} as unknown as KickResult;
  try {
    for (const zone of [0,1,2,3,4,5] as const) {
      act(()=>root.render(<CourseMap result={base} role="shooter" targetZone={zone}/>));
      const rect=el.querySelector('svg [data-target-zone]')!;
      expect(rect.getAttribute('data-target-zone')).toBe(String(zone));
      expect(Number(rect.getAttribute('x'))).toBeCloseTo([40.2,113.4,186.6][zone%3]!);
      expect(Number(rect.getAttribute('y'))).toBeCloseTo(zone>=3?45.8:84.5);
      expect(Number(rect.getAttribute('height'))).toBeCloseTo(zone>=3?38.7:34.5);
      expect(el.querySelector('.course-target')?.textContent).toContain(zone===4?'Target hit!':'Target missed');
      expect(el.querySelector('.course-pitch path[data-zone-grid]')?.getAttribute('d')).toContain('84.5');
    }
    act(()=>root.render(<CourseMap result={{...base,outcome:'saved'}} role="shooter" targetZone={4}/>));
    expect(el.querySelector('.course-target')?.textContent).toContain('Target missed');
    act(()=>root.render(<CourseMap result={{...base,crossing:null}} role="shooter" targetZone={4}/>));
    expect(el.querySelector('.course-target')?.textContent).toContain('Target missed');
    act(()=>root.render(<CourseMap result={base} role="keeper" targetZone={4}/>));
    expect(el.querySelector('[data-target-zone]')).toBeNull();
    expect(el.querySelector('.course-target')).toBeNull();
    act(()=>root.render(<CourseMap result={base} role="shooter"/>));
    expect(el.querySelector('[data-target-zone]')).toBeNull();
  }finally {act(()=>root.unmount());el.remove();vi.unstubAllGlobals();}
});

it('shows the intended and chosen keeper-side directions and actual accepted time independently of save outcome',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  useGame.getState().set({lang:'en'});
  const result={outcome:'saved',target:{x:-2,y:1},crossing:null,keeperTarget:{x:2,y:1},keeperCommitAt:.04,timingErrorMs:null} as unknown as KickResult;
  try {
    act(()=>root.render(<CourseMap result={result} role="keeper" read={{side:1,choice:-1,commitMs:40,verdict:'late'}}/>));
    const report=el.querySelector('.read-analysis')!;
    expect(report.querySelector('[data-read-intended]')?.textContent?.toLowerCase()).toContain('right');
    expect(report.querySelector('[data-read-choice]')?.textContent?.toLowerCase()).toContain('left');
    expect(report.querySelector('[data-read-time]')?.textContent).toContain('+40ms');
    expect(report.textContent).toContain('After contact');
    act(()=>root.render(<CourseMap result={{...result,keeperTarget:null}} role="keeper" read={{side:0,choice:null,commitMs:null,verdict:'noCommit'}}/>));
    expect(el.querySelector('[data-read-choice]')?.textContent).toContain('No input');
    expect(el.querySelector('[data-read-time]')?.textContent).not.toContain('0ms');
    expect(el.querySelector('.read-analysis')?.textContent).toContain('No committed dive');
    act(()=>root.render(<CourseMap result={result} role="keeper"/>));
    expect(el.querySelector('.read-analysis')).toBeNull();
    act(()=>root.render(<CourseMap result={result} role="shooter" read={{side:1,choice:-1,commitMs:40,verdict:'late'}}/>));
    expect(el.querySelector('.read-analysis')).toBeNull();
  }finally {act(()=>root.unmount());el.remove();vi.unstubAllGlobals();}
});


it('shows the intended keeper drill area in the keeper camera while keeping save and miss outcomes independent',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  useGame.getState().set({lang:'en'});
  const base={outcome:'saved',target:{x:2.6,y:.5},crossing:null,keeperTarget:{x:2.4,y:1},timingErrorMs:null} as unknown as KickResult;
  try{
    for(const zone of [0,1,2,3,4,5] as const){
      act(()=>root.render(<CourseMap result={base} role="keeper" keeperZone={zone}/>));
      const rect=el.querySelector('svg [data-keeper-zone]')!;
      expect(rect.getAttribute('data-keeper-zone')).toBe(String(zone));
      expect(Number(rect.getAttribute('x'))).toBeCloseTo([186.6,113.4,40.2][zone%3]!);
      expect(Number(rect.getAttribute('y'))).toBeCloseTo(zone>=3?45.8:84.5);
      expect(el.querySelector('.course-keeper-target')?.textContent).toContain((zone>=3?'high ':'low ')+['right','centre','left'][zone%3]);
      expect(el.querySelector('.course-target')).toBeNull();
      expect(el.textContent).not.toContain('Target missed');
      expect(el.querySelector('svg [data-kind=crossing]')).toBeNull();
    }
    act(()=>root.render(<CourseMap result={base} role="shooter" keeperZone={2}/>));
    expect(el.querySelector('[data-keeper-zone]')).toBeNull();
  }finally{act(()=>root.unmount());el.remove();vi.unstubAllGlobals();}
});
