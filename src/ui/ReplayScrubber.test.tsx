// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {ReplayScrubber} from './ReplayScrubber';
import {useGame} from '../app/store';

describe('replay scrubber',()=>{
  let root:Root,host:HTMLElement;
  const seek=vi.fn();
  beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();useGame.getState().set({lang:'en'});host=document.createElement('div');document.body.append(host);root=createRoot(host);});
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
  const render=(current:number)=>act(()=>root.render(<ReplayScrubber timeline={{start:-1.234,end:.567,current}} seek={seek}/>));
  const buttons=()=>Array.from(host.querySelectorAll('button'));
  it('seeks exactly 50ms on either side of the current simulation time',()=>{
    render(-.2);act(()=>buttons()[0]!.click());expect(seek).toHaveBeenLastCalledWith(-.25);
    act(()=>buttons()[1]!.click());expect(seek.mock.lastCall?.[0]).toBeCloseTo(-.15);
  });
  it('disables the backward step at the actual first frame and clamps a small remaining step',()=>{
    render(-1.234);expect(buttons()[0]!.disabled).toBe(true);
    render(.55);act(()=>buttons()[1]!.click());expect(seek).toHaveBeenLastCalledWith(.567);
  });
  it('can show just a compact time slider with a cross-relative label instead of the kick-contact clock',()=>{
    act(()=>root.render(<ReplayScrubber timeline={{start:0,end:2,current:.5}} seek={seek} compact label="Time (ms)"/>));
    expect(buttons()).toHaveLength(0);
    const range=host.querySelector('input')!;expect(range.max).toBe('100');expect(range.value).toBe('25');
    expect(range.getAttribute('aria-label')).toBe('Time (ms)');expect(range.getAttribute('aria-valuetext')).toBe('500 ms');
  });
  it('uses the whole real buffer and describes the current simulation time',()=>{
    render(-1.234);const slider=host.querySelector('input')!;expect(slider.value).toBe('0');expect(slider.getAttribute('aria-valuetext')).toBe('-1234 ms');
    render(.567);expect(slider.value).toBe('1000');expect(slider.getAttribute('aria-valuetext')).toBe('567 ms');
  });
});
