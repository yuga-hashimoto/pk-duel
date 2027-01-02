// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useGame,type ReviewedKick} from '../app/store';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Result} from './Reports';

const kick=(p:Partial<ReviewedKick>={}):ReviewedKick=>({
  at:0,mode:'shootout',role:'shooter',difficulty:'pro',opponentId:'brandt',
  success:true,outcome:'goal',target:{x:0,y:1},crossing:{x:0,y:1},speed:18,
  keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.3,reactionMs:null,
  timingErrorMs:null,decisions:[],reason:null,...p,
});
it('keeps shooting and goalkeeping reaction times separate on a completed PK duel',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const kicks=[kick({reactionMs:200}),kick({reactionMs:400,success:false,outcome:'saved'}),kick({role:'keeper',reactionMs:100,success:true,outcome:'saved'}),kick({role:'keeper',reactionMs:120,success:false,outcome:'goal'}),kick({role:'keeper',reactionMs:null,success:false,outcome:'miss'})];
  useGame.getState().set({lang:'en',result:{mode:'shootout',won:true,kicks,you:[true,false],cpu:[false,true,false]},screen:'result'});
  try {
    act(()=>root.render(<Ctl.Provider value={{} as GameController}><Result/></Ctl.Provider>));
    const shooter=host.querySelector('[data-match-role="shooter"]')!,keeper=host.querySelector('[data-match-role="keeper"]')!;
    expect(shooter.textContent).toContain('1/2');
    expect(shooter.textContent).toContain('300ms');
    expect(keeper.textContent).toContain('1/3');
    const stat=(container:Element,label:string)=>[...container.querySelectorAll('dt')].find(x=>x.textContent===label)?.nextElementSibling?.textContent;
    expect(stat(keeper,'Saves')).toBe('1/3');
    expect(stat(keeper,'No-goal kicks')).toBe('2/3');
    expect(stat(shooter,'No-goal kicks')).toBeUndefined();
    expect(keeper.textContent).toContain('110ms');
    expect(keeper.textContent).not.toContain('300ms');
    expect(host.querySelector('.res-card')!.textContent).not.toContain('205ms');
    // A solo series still uses its existing single-role layout.
    act(()=>useGame.getState().set({result:{mode:'shooter',won:null,kicks:kicks.slice(0,2),you:[true,false],cpu:[]}}));
    expect(host.querySelector('[data-match-role="keeper"]')).toBeNull();
    expect(host.querySelector('.res-card')!.textContent).toContain('300ms');
    act(()=>useGame.getState().set({result:{mode:'keeper',won:null,kicks:kicks.slice(2),you:[true,false,false],cpu:[]}}));
    const solo=host.querySelector('.res-card')!;
    expect(stat(solo,'Saves')).toBe('1');
    expect(stat(solo,'No-goal kicks')).toBe('2/3');
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('offers sharing for a complete ordinary goalkeeper series, but not an unfinished or archive attempt',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const kicks=[kick({mode:'keeper',role:'keeper',difficulty:'legend',outcome:'saved'}),kick({mode:'keeper',role:'keeper',difficulty:'legend',outcome:'miss',success:false}),kick({mode:'keeper',role:'keeper',difficulty:'legend',outcome:'goal',success:false})];
  const result={mode:'keeper' as const,won:null,kicks,you:[true,false,false],cpu:[]};
  useGame.getState().set({lang:'en',result,screen:'result'});
  const share=()=>host.querySelector('.res-actions button[aria-label="Share score"]');
  try{
    act(()=>root.render(<Ctl.Provider value={{} as GameController}><Result/></Ctl.Provider>));
    expect(share()).not.toBeNull();
    act(()=>useGame.getState().set({result:{...result,kicks:kicks.slice(0,2),you:[true,false]}}));
    expect(share()).toBeNull();
    act(()=>useGame.getState().set({result:{...result,daily:{day:20815,best:3,archive:true}}}));
    expect(share()).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('shows actual played AI opponents on the offline shootout result, without fabricating a lineup',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const result={mode:'shootout' as const,won:true,you:[true,true],cpu:[false,false],
    kicks:[kick({opponentId:'brandt'}),kick({role:'keeper',opponentId:'vega',outcome:'miss',success:false}),kick({opponentId:'brandt'}),kick({role:'keeper',opponentId:'sorel',outcome:'saved'})]};
  useGame.getState().set({lang:'en',result,screen:'result'});
  const rival=()=>host.querySelector('.res-board .res-side:last-child')!;
  const faces=()=>[...rival().querySelectorAll<HTMLImageElement>('img[data-opponent-card]')].map(x=>[x.dataset.opponentCard,x.dataset.role,x.alt]);
  try{
    act(()=>root.render(<Ctl.Provider value={{} as GameController}><Result/></Ctl.Provider>));
    expect(rival().querySelector('b')?.textContent).toBe('Opponent');
    expect(faces().map(([id,role])=>[id,role])).toEqual([['vega','shooter'],['brandt','keeper']]);
    expect(faces().every(([, ,alt])=>!!alt)).toBe(true);
    expect(rival().textContent).not.toContain('CPU');expect(rival().textContent).not.toContain('AI');
    // Missing/mismatched records are not replaced with unrelated catalog cards.
    act(()=>useGame.getState().set({result:{...result,kicks:[kick({opponentId:'vega'}),kick({role:'keeper',opponentId:'brandt'}),kick({opponentId:'missing'})]}}));
    expect(faces()).toEqual([]);expect(rival().querySelector('.res-cpu')?.textContent).toBe('?');
    act(()=>useGame.getState().set({result:{...result,kicks:[kick({opponentId:'brandt'})]}}));
    expect(faces().map(([id,role])=>[id,role])).toEqual([['brandt','keeper']]);
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
