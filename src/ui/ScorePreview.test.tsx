// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {useGame} from '../app/store';
import {ScorePreview} from './ResultActions';

vi.mock('@capacitor/core',async(importOriginal)=>({...await importOriginal<typeof import('@capacitor/core')>(),Capacitor:{isNativePlatform:vi.fn()}}));
vi.mock('@capacitor/share',()=>({Share:{canShare:vi.fn(),share:vi.fn()}}));
const score='PK Stars  3–1\nYou  ●●●\nOpponent  ○●○';
/** On the web the game's own address is the last line; this app build has no server to link to. */
const linked=()=>`${score}\n${location.origin}/`;
let host:HTMLDivElement,root:Root;
const button=()=>host.querySelector<HTMLButtonElement>('.res-preview > button')!;
const render=()=>act(()=>root.render(<ScorePreview text={score}><span>Image action</span></ScorePreview>));
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.resetAllMocks();useGame.getState().set({lang:'en'});
  vi.mocked(Share.canShare).mockResolvedValue({value:true});
  vi.mocked(Share.share).mockResolvedValue({});
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
it('shares exactly the visible text through the native sheet even without navigator.share',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  const writeText=vi.fn();vi.stubGlobal('navigator',{clipboard:{writeText}});
  render();expect(Share.share).not.toHaveBeenCalled();
  expect(button().textContent).toBe('Share score');
  await act(async()=>button().click());
  expect(Share.share).toHaveBeenCalledExactlyOnceWith({text:score});
  expect(writeText).not.toHaveBeenCalled();
});
it('blocks repeat taps, preserves manual text and permits retry after native failure',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  let fail:(reason:Error)=>void=()=>{};
  vi.mocked(Share.share).mockImplementationOnce(()=>new Promise((_,reject)=>{fail=reject;}));
  render();
  await act(async()=>{button().click();button().click();});
  expect(Share.share).toHaveBeenCalledTimes(1);expect(button().disabled).toBe(true);
  await act(async()=>fail(Error('native share failed')));
  expect(host.querySelector('textarea')?.value).toBe(score);
  expect(host.querySelector('[role=status]')?.textContent).toBe('That did not work. Please try again.');
  expect(button().disabled).toBe(false);
  await act(async()=>button().click());expect(Share.share).toHaveBeenCalledTimes(2);
});
it('does not copy or report a native cancellation as an error',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  const writeText=vi.fn();vi.stubGlobal('navigator',{clipboard:{writeText}});
  vi.mocked(Share.share).mockRejectedValueOnce(Error('Share canceled'));
  render();await act(async()=>button().click());
  expect(Share.share).toHaveBeenCalledWith({text:score});
  expect(writeText).not.toHaveBeenCalled();
  expect(host.querySelector('[role=status]')?.textContent).toBe('');
  expect(button().disabled).toBe(false);
});
it('keeps browser clipboard fallback without invoking a native plugin',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  const writeText=vi.fn(async()=>{});vi.stubGlobal('navigator',{clipboard:{writeText}});
  render();await act(async()=>button().click());expect(writeText).toHaveBeenCalledExactlyOnceWith(linked());
  expect(Share.share).not.toHaveBeenCalled();
});
it('keeps native retry and manual fallback when the OS cannot share',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  vi.mocked(Share.canShare).mockResolvedValue({value:false});
  render();await act(async()=>button().click());
  expect(Share.share).not.toHaveBeenCalled();
  expect(host.querySelector('textarea')?.value).toBe(score);
  expect(host.querySelector('[role=status]')?.textContent).toBe('That did not work. Please try again.');
  expect(button().disabled).toBe(false);
});
it('marks a Japanese player’s plain address so that its preview is Japanese',()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  useGame.getState().set({lang:'ja'});render();
  expect(host.querySelector('textarea')?.value).toBe(`${linked()}?l=ja`);
});
it('preserves the browser Web Share action and exact text',async()=>{
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  const share=vi.fn(async()=>{});const writeText=vi.fn();
  vi.stubGlobal('navigator',{share,clipboard:{writeText}});
  render();expect(button().textContent).toBe('Share score');
  await act(async()=>button().click());
  expect(share).toHaveBeenCalledExactlyOnceWith({text:linked()});
  expect(writeText).not.toHaveBeenCalled();expect(Share.share).not.toHaveBeenCalled();
});
