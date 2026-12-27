// @vitest-environment jsdom
import {act,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {STARTER_CARDS,TAKERS} from '../core/cards';
import type {Card} from '../core/cards';
import {useGame} from '../app/store';
import {translate} from '../i18n';
import {AlbumFilters,useAlbum} from './AlbumFilters';
import {formKey,kickKey} from './Kicks';

it('exposes compact rarity and signed-player style filters without applying taker attributes to goalkeepers',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  useGame.getState().set({lang:'en'});
  function View(){
    const [kind,setKind]=useState<Card['kind']>('taker');
    const album=useAlbum(kind,STARTER_CARDS,'en');
    return <><button className="switch-kind" onClick={()=>setKind(kind==='taker'?'keeper':'taker')}>Switch</button><AlbumFilters album={album}/><output>{album.list.map(c=>c.id).join(',')}</output></>;
  }
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const click=(selector:string,txt:string)=>act(()=>{
    const b=[...host.querySelectorAll<HTMLButtonElement>(selector)].find(el=>el.textContent===txt);
    expect(b,txt).toBeDefined();b!.click();
  });
  const group=(name:string)=>`[role=group][aria-label="${name}"] button`;
  const shown=()=>host.querySelector('output')!.textContent!.split(',').filter(Boolean);
  try{
    act(()=>root.render(<View/>));
    const advanced=host.querySelector<HTMLButtonElement>('.album-advanced-toggle')!;
    expect(advanced).not.toBeNull();
    expect(advanced.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.album-advanced')).toBeNull();
    act(()=>advanced.click());
    expect(advanced.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('[aria-label="Signature kick"]')).toBeNull();
    click(group('Rarity'),'★5');
    expect(shown().sort()).toEqual(TAKERS.filter(c=>c.rarity===5).map(c=>c.id).sort());
    click(group('Rarity'),'All players');
    click('[role=group][aria-label="Cards"] button','Signed');
    const chosen=TAKERS.find(c=>!!STARTER_CARDS[c.id])!;
    click(group('Signature kick'),translate('en',kickKey(chosen.signature)));
    click(group('Form'),translate('en',formKey(chosen.profile.form)));
    const expected=TAKERS.filter(c=>!!STARTER_CARDS[c.id]&&c.signature===chosen.signature&&c.profile.form===chosen.profile.form).map(c=>c.id);
    expect(shown().sort()).toEqual(expected.sort());
    act(()=>host.querySelector<HTMLButtonElement>('.switch-kind')!.click());
    expect(host.querySelector('[aria-label="Signature kick"]')).toBeNull();
    expect(shown()).toEqual(['mizuno']);
    act(()=>host.querySelector<HTMLButtonElement>('.switch-kind')!.click());
    expect(shown().sort()).toEqual(expected.sort());
    click('[role=group][aria-label="Cards"] button','Not signed');
    expect(host.querySelector('[aria-label="Signature kick"]')).toBeNull();
    expect(shown().length).toBeGreaterThan(0);
    expect(shown().every(id=>!STARTER_CARDS[id])).toBe(true);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
