// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {Capacitor} from '@capacitor/core';
import {shareNativeImage} from '../app/nativeImageShare';
import {useGame} from '../app/store';
import {ImageExportActions} from './ImageExportActions';
const PLAY='http://localhost:3000/?via=image';
vi.mock('@capacitor/core',async(importOriginal)=>({...await importOriginal<typeof import('@capacitor/core')>(),Capacitor:{isNativePlatform:vi.fn()}}));
vi.mock('../app/nativeImageShare',()=>({shareNativeImage:vi.fn()}));
let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
const file=new File(['png'],'pk-score.png',{type:'image/png'});
const btn=(name:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===name);
const render=()=>act(()=>root.render(<ImageExportActions image={{file,url:'blob:score'}}/>));
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.resetAllMocks();
  useGame.getState().set({lang:'en'});
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
it('uses one explicit platform share action on a native app, not a browser-only download',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  vi.mocked(shareNativeImage).mockResolvedValue('shared');
  render();expect(btn('Save image')).toBeUndefined();expect(btn('Share image')).toBeDefined();expect(shareNativeImage).not.toHaveBeenCalled();
  await act(async()=>btn('Share image')!.click());expect(shareNativeImage).toHaveBeenCalledExactlyOnceWith(file,'');
});
it('keeps browser download and Web Share as before',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  const share=vi.fn(async()=>{});vi.stubGlobal('navigator',{canShare:()=>true,share});
  render();expect(btn('Save image')).toBeDefined();expect(btn('Share image')).toBeDefined();
  await act(async()=>btn('Share image')!.click());expect(share).toHaveBeenCalledExactlyOnceWith({files:[file],text:PLAY});expect(shareNativeImage).not.toHaveBeenCalled();
});
it('prevents duplicate native sheets while sharing and handles failure without claiming success',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  let finish:(v:'unavailable')=>void=()=>{};
  vi.mocked(shareNativeImage).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  render();
  act(()=>{btn('Share image')!.click();btn('Share image')!.click();});
  expect(shareNativeImage).toHaveBeenCalledTimes(1);expect(btn('Share image')!.disabled).toBe(true);
  await act(async()=>finish('unavailable'));
  expect(host.querySelector('[role=status]')?.textContent).toBe('That did not work. Please try again.');expect(btn('Share image')!.disabled).toBe(false);
});
