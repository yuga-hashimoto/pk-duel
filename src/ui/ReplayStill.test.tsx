// @vitest-environment jsdom
import {act,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {GameController} from '../app/controller';
import {useGame} from '../app/store';
import {Ctl} from './hooks';
import {ReplayStillButton} from './ReplayStill';

let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
const create=vi.fn(()=> 'blob:replay'),revoke=vi.fn(),share=vi.fn(async()=>{}),capture=vi.fn<()=>Promise<File|null>>();
const image=()=>new File(['png'],'pk-replay.png',{type:'image/png'});
function Harness(){
  const [open,setOpen]=useState(false);
  return <Ctl.Provider value={{practiceCaptureFrame:capture} as unknown as GameController}><ReplayStillButton open={open} onOpenChange={setOpen}/></Ctl.Provider>;
}
const find=(name:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===name)!;
async function click(name:string){await act(async()=>find(name).click());}
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('URL',{createObjectURL:create,revokeObjectURL:revoke});
  vi.stubGlobal('navigator',{canShare:()=>true,share,getGamepads:()=>[]});
  create.mockClear();revoke.mockClear();share.mockClear();capture.mockReset();
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
  useGame.getState().set({lang:'en'});
  act(()=>root.render(<Harness/>));
});
afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
it('makes a captured image available for explicit sharing, and releases it when the dialog closes',async()=>{
  capture.mockResolvedValue(image());
  await click('Replay image');
  expect(host.querySelector('dialog[open] img')?.getAttribute('src')).toBe('blob:replay');
  expect(capture).toHaveBeenCalledTimes(1);expect(share).not.toHaveBeenCalled();
  await click('Share image');expect(share).toHaveBeenCalledExactlyOnceWith({files:[expect.objectContaining({name:'pk-replay.png',type:'image/png'})]});
  await click('Close');expect(host.querySelector('dialog')).toBeNull();expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:replay');
});
it('ignores a PNG that finishes encoding after the user closes the preview',async()=>{
  let resolve:(file:File|null)=>void=()=>{};
  capture.mockImplementation(()=>new Promise(r=>{resolve=r;}));
  await click('Replay image');expect(host.textContent).toContain('Preparing image');
  await click('Close');await act(async()=>resolve(image()));
  expect(host.querySelector('dialog')).toBeNull();expect(create).not.toHaveBeenCalled();expect(share).not.toHaveBeenCalled();
});
it('shows a retryable error instead of save or share when capture fails',async()=>{
  capture.mockResolvedValue(null);
  await click('Replay image');expect(host.textContent).toContain('Could not capture the frame');
  expect(find('Save image')).toBeUndefined();expect(find('Share image')).toBeUndefined();
  await click('Close');capture.mockResolvedValue(image());await click('Replay image');
  expect(find('Save image')).toBeDefined();
});
