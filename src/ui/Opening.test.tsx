// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {Opening} from './Scout';
import {Ctl} from './hooks';
import {useGame} from '../app/store';
import {ofRarity} from '../core/cards';
import type {GameController} from '../app/controller';

function run(reduced:boolean,check:(host:HTMLDivElement,showcase:ReturnType<typeof vi.fn>,done:ReturnType<typeof vi.fn>)=>void){
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.useFakeTimers();
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:reduced})));
  const showcase=vi.fn(),done=vi.fn(),ctl={showcase,sound:vi.fn()} as unknown as GameController;
  const card={id:ofRarity(5)[0]!.id,isNew:true,level:1,coins:0};
  useGame.getState().set({lang:'en'});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{act(()=>root.render(<Ctl.Provider value={ctl}><Opening cards={[card]} onDone={done}/></Ctl.Provider>));check(host,showcase,done);}
  finally{act(()=>root.unmount());host.remove();vi.useRealTimers();vi.unstubAllGlobals();}
}

it('provides a focused primary button in every rare-pack phase, not only the initial pack',()=>run(false,(host,showcase,done)=>{
  const primary=()=>host.querySelector<HTMLButtonElement>('button[data-primary]')!;
  expect(primary().classList.contains('pack')).toBe(true);
  act(()=>primary().click());expect(host.querySelector('.opening.walk')).not.toBeNull();
  expect(primary()).not.toBeNull();expect(document.activeElement).toBe(primary());
  act(()=>primary().click());expect(host.querySelector('.opening.face')).not.toBeNull();
  expect(showcase).toHaveBeenCalledWith(ofRarity(5)[0]!.id);
  act(()=>primary().click());expect(host.querySelector('.opening.sum')).not.toBeNull();
  expect(document.activeElement).toBe(primary());
  act(()=>primary().click());expect(done).toHaveBeenCalledTimes(1);
}));

it('shows the reward immediately without the decorative player walk under reduced motion',()=>run(true,(host,showcase)=>{
  act(()=>host.querySelector<HTMLButtonElement>('.pack')!.click());
  expect(host.querySelector('.opening.face .card')).not.toBeNull();
  expect(host.querySelector('.opening.walk')).toBeNull();
  expect(showcase).not.toHaveBeenCalledWith(ofRarity(5)[0]!.id);
}));
