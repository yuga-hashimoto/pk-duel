// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cardOf} from '../core/cards';
import {useGame} from '../app/store';
import {createCardImage} from '../app/cardImage';
import {CardShare} from './CardShare';
vi.mock('../app/cardImage',async(importOriginal)=>({...await importOriginal<typeof import('../app/cardImage')>(),createCardImage:vi.fn()}));
let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
const create=vi.fn(()=> 'blob:card'),revoke=vi.fn(),share=vi.fn(async()=>{});
const image=()=>new File(['png'],'pk-card-astra.png',{type:'image/png'});
const card=cardOf('astra')!;
const click=async(el:Element)=>{await act(async()=>(el as HTMLElement).click());};
const button=(name:string)=>[...host.querySelectorAll('dialog button')].find(b=>b.textContent===name)!;
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('URL',{createObjectURL:create,revokeObjectURL:revoke});
  vi.stubGlobal('navigator',{canShare:()=>true,share,getGamepads:()=>[]});
  create.mockClear();revoke.mockClear();share.mockClear();vi.mocked(createCardImage).mockReset();
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
  useGame.getState().set({lang:'en'});
  act(()=>root.render(<CardShare card={card} level={10}/>));
});
afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
it('only sends a local image on explicit share, then revokes it',async()=>{
  vi.mocked(createCardImage).mockResolvedValue(image());
  await click(host.querySelector('.card-share-button')!);
  expect(vi.mocked(createCardImage)).toHaveBeenCalledWith(expect.objectContaining({id:'astra',level:10,max:true}),'PK Stars',expect.stringContaining('astra.webp'));
  expect(host.querySelector('dialog[open] img')?.getAttribute('src')).toBe('blob:card');
  expect(share).not.toHaveBeenCalled();
  await click(button('Share image'));
  expect(share).toHaveBeenCalledExactlyOnceWith({files:[expect.objectContaining({name:'pk-card-astra.png'})]});
  await click(button('Close'));
  expect(host.querySelector('dialog')).toBeNull();expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:card');
});
it('discards an image that finishes after closing',async()=>{
  let finish:(f:File)=>void=()=>{};
  vi.mocked(createCardImage).mockImplementation(()=>new Promise(r=>{finish=r;}));
  await click(host.querySelector('.card-share-button')!);
  await click(button('Close'));await act(async()=>finish(image()));
  expect(create).not.toHaveBeenCalled();expect(share).not.toHaveBeenCalled();
});
it('allows closing or trying again if the portrait cannot be loaded',async()=>{
  vi.mocked(createCardImage).mockRejectedValue(Error('missing'));
  await click(host.querySelector('.card-share-button')!);
  expect(host.querySelector('dialog')?.textContent).toContain('Could not capture the frame');
  expect(button('Save image')).toBeUndefined();
  await click(button('Close'));
  vi.mocked(createCardImage).mockResolvedValue(image());
  await click(host.querySelector('.card-share-button')!);
  expect(button('Save image')).toBeDefined();
});
