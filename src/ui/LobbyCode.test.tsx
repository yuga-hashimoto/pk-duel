// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {useGame,type Duel} from '../app/store';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Lobby} from './Online';

const waiting:Duel={phase:'seeking',mode:'friend',code:'0042',why:null,match:null,away:false,broken:false,again:null,result:null};
describe('friend lobby waiting code',()=>{
  let host:HTMLDivElement,root:Root;
  const cancelSeek=vi.fn(),writeText=vi.fn();
  const ctl={cancelSeek} as unknown as GameController;
  const copy=()=>[...host.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='Copy');
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('navigator',{clipboard:{writeText}});
    vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
    cancelSeek.mockClear();writeText.mockReset();
    useGame.getState().set({lang:'en',screen:'lobby',duel:waiting});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Lobby/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();useGame.getState().set({duel:null});});
  it('copies exactly the public four-digit invitation code, including leading zeroes',async()=>{
    writeText.mockResolvedValue(undefined);
    expect(copy()).not.toBeUndefined();
    await act(async()=>copy()!.click());
    expect(writeText).toHaveBeenCalledExactlyOnceWith('0042');
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Copied');
  });
  it('selects the code for manual copying without claiming success if clipboard access fails',async()=>{
    writeText.mockRejectedValue(new Error('No clipboard'));
    await act(async()=>copy()!.click());
    const input=host.querySelector<HTMLInputElement>('.seek .code')!;
    expect(input.readOnly).toBe(true);expect(input.value).toBe('0042');
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);expect(input.selectionEnd).toBe(4);
    expect(host.querySelector('[role="status"]')?.textContent??'').not.toBe('Copied');
  });
  it('supports keyboard cancellation without resubmitting or copying a code',()=>{
    act(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true,cancelable:true})));
    expect(cancelSeek).toHaveBeenCalledOnce();expect(writeText).not.toHaveBeenCalled();
  });
});
