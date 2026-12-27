// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {useGame} from '../app/store';
import {DEFAULTS} from '../storage/db';
import {App} from './App';

describe('startup failure recovery',()=>{
  let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    history.replaceState(null,'','/');
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    useGame.getState().set({screen:'error',lang:'en',settings:DEFAULTS,duel:null,bootFailure:'engine'});
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();useGame.getState().set({screen:'boot',bootFailure:null});});
  const render=()=>act(()=>root.render(<App controller={null}/>));
  it('explains a non-graphics startup failure without falsely blaming the GPU, and offers retry',()=>{
    render();
    expect(host.textContent).toContain('Could not start the game');
    expect(host.textContent).not.toContain('hardware acceleration');
    expect(host.querySelector('button')?.textContent).toContain('Retry');
    expect(host.querySelectorAll('button')).toHaveLength(1);
  });
  it('offers retry and the lower graphics alternative for renderer failures',()=>{
    useGame.getState().set({bootFailure:'graphics',settings:{...DEFAULTS,quality:'high'}});render();
    expect(host.textContent).toContain('3D graphics could not start');
    expect([...host.querySelectorAll('button')].map(b=>b.textContent)).toEqual(['Retry','Try low graphics']);
  });
  it('never strands a player who is already using low graphics',()=>{
    useGame.getState().set({bootFailure:'graphics',settings:{...DEFAULTS,quality:'low'}});render();
    expect([...host.querySelectorAll('button')].map(b=>b.textContent)).toEqual(['Retry']);
    history.replaceState(null,'','/?quality=high');
    render();expect(host.querySelectorAll('button')).toHaveLength(2);
  });
});
