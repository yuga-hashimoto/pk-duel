// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {STARTERS,STARTER_CARDS} from '../core/cards';
import {useGame,type Duel} from '../app/store';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Versus,DuelResult} from './Online';

const players= [
  {id:'a',name:'A',rating:1000,squad:STARTERS,levels:STARTER_CARDS},
  {id:'b',name:'B',rating:1100,squad:STARTERS,levels:STARTER_CARDS},
] as const;
const versus=(cpu:null|1=null):Duel=>({phase:'versus',mode:'ranked',code:null,why:null,match:{k:'match',seat:0,players,cpu,friendly:false,stake:0,now:0},away:false,broken:false,again:null,result:null});

describe('online quick-chat',()=>{
  let root:Root,host:HTMLElement;
  const emote=vi.fn();
  const ctl={emote,rematch:vi.fn(),play:vi.fn(),quit:vi.fn(),leaveTable:vi.fn(),club:{friendAction:vi.fn()}} as unknown as GameController;
  const render=(result=false)=>act(()=>root.render(<Ctl.Provider value={ctl}>{result?<DuelResult/>:<Versus/>}</Ctl.Provider>));
  const button=(name:string)=>[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name);
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
    emote.mockReset();vi.mocked(ctl.rematch).mockClear();useGame.getState().set({lang:'ja',screen:'play',duel:versus(),emotes:[null,null]});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();useGame.getState().set({duel:null,screen:'title',emotes:[null,null]});vi.unstubAllGlobals();});
  it('sends two localized fixed messages and the original emojis before play',()=>{
    render();
    const hello=button('よろしく！'),challenge=button('負けないぞ！'),wave=button('手を振る');
    expect(hello).toBeDefined();expect(challenge).toBeDefined();expect(wave).toBeDefined();expect(button('対戦ありがとう！')).toBeUndefined();expect(button('再戦しよう！')).toBeUndefined();
    act(()=>hello!.click());act(()=>challenge!.click());act(()=>wave!.click());
    expect(emote.mock.calls).toEqual([[0,'hello'],[2,'challenge'],[0,undefined]]);
    expect(host.querySelectorAll('.versus .card')).toHaveLength(12);
  });
  it('shows received preset text and never marks a CPU opponent as AI',()=>{
    act(()=>useGame.getState().set({duel:versus(1)}));render();
    expect(host.querySelector('.versus .theirs')?.textContent).not.toContain('AI');expect(host.querySelector('.versus .theirs')?.textContent).not.toContain('CPU');
    act(()=>useGame.getState().set({emotes:[{i:0,at:1,preset:'hello'},{i:2,at:1,preset:'challenge'}]}));
    expect(host.querySelector('[data-message-side="me"]')?.textContent).toContain('よろしく！');
    expect(host.querySelector('[data-message-side="them"]')?.textContent).toContain('負けないぞ！');
    expect(host.querySelector('[data-message-side="them"] small')?.textContent).toBe('対戦相手');expect(host.textContent).not.toContain('AI');
  });
  it.each([null,1] as const)('closes and disables chat immediately when the opponent leaves (CPU seat: %s)',(cpu)=>{
    act(()=>useGame.getState().set({screen:'result',duel:{...versus(cpu),phase:'over',again:{open:true,wants:[false,false]},result:{won:true,reason:'score',reward:null}},emotes:[{i:0,at:1,preset:'hello'},null]}));
    render(true);const chat=host.querySelector<HTMLButtonElement>('.duel-result-messages button')!;
    expect(chat.disabled).toBe(false);act(()=>chat.click());expect(button('手を振る')).toBeDefined();expect(button('対戦ありがとう！')).toBeDefined();
    act(()=>useGame.getState().set({duel:{...useGame.getState().duel!,again:{open:false,wants:[false,false],why:'left'}}}));
    expect(chat.disabled).toBe(true);expect(chat.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.quick-popover')).toBeNull();expect(button('手を振る')).toBeUndefined();expect(button('対戦ありがとう！')).toBeUndefined();
    expect(host.querySelector('[data-message-side="me"]')?.textContent).toContain('よろしく！');
    act(()=>chat.click());expect(emote).not.toHaveBeenCalled();
  });
  it.each([undefined,'coins'] as const)('keeps farewell emojis when only the rematch closes (%s)',(why)=>{
    act(()=>useGame.getState().set({screen:'result',duel:{...versus(1),phase:'over',again:{open:false,wants:[false,false],why},result:{won:true,reason:'score',reward:null}}}));
    render(true);const chat=host.querySelector<HTMLButtonElement>('.duel-result-messages button')!;
    expect(chat.disabled).toBe(false);act(()=>chat.click());
    expect(button('再戦しよう！')).toBeUndefined();expect(button('よろしく！')).toBeUndefined();expect(button('負けないぞ！')).toBeUndefined();const gg=button('対戦ありがとう！')!;expect(gg).toBeDefined();act(()=>gg.click());expect(emote).toHaveBeenCalledWith(4,'goodGame');const wave=button('手を振る')!;expect(wave).toBeDefined();act(()=>wave.click());expect(emote).toHaveBeenCalledWith(0,undefined);
  });
  it('shows a disabled rematch while awaiting confirmation, then disables an unavailable table',()=>{
    act(()=>useGame.getState().set({lang:'en',screen:'result',duel:{...versus(),phase:'over',result:{won:true,reason:'score',reward:null}}}));
    render(true);
    const primary=()=>host.querySelector<HTMLButtonElement>('.res-foot > .big')!;
    expect(primary().textContent).toContain('Play again');expect(primary().disabled).toBe(true);
    expect(button('New opponent')).toBeDefined();act(()=>primary().click());expect(ctl.rematch).not.toHaveBeenCalled();
    const chat=host.querySelector<HTMLButtonElement>('.quick-trigger')!;act(()=>chat.click());
    expect(button('Good game!')).toBeDefined();expect(button('Let’s play again!')).toBeUndefined();
    act(()=>useGame.getState().set({duel:{...useGame.getState().duel!,again:{open:true,wants:[false,false]}}}));
    expect(primary().disabled).toBe(false);expect(button('Let’s play again!')).toBeDefined();
    act(()=>useGame.getState().set({duel:{...useGame.getState().duel!,broken:true}}));
    expect(chat.disabled).toBe(true);expect(host.querySelector('.quick-popover')).toBeNull();
    expect(primary().textContent).toContain('New opponent');expect(host.textContent).toContain('Reconnecting');
    act(()=>useGame.getState().set({duel:{...useGame.getState().duel!,broken:false}}));
    expect(chat.disabled).toBe(false);expect(chat.getAttribute('aria-expanded')).toBe('false');
    act(()=>useGame.getState().set({duel:{...useGame.getState().duel!,tableClosed:true,again:{open:false,wants:[false,false]}}}));
    expect(chat.disabled).toBe(true);expect(primary().textContent).toContain('New opponent');
    expect(host.textContent).not.toContain('Your opponent has left');
  });
  it('explains an interrupted connection on the versus screen where chat is disabled',()=>{
    act(()=>useGame.getState().set({lang:'en',duel:{...versus(),broken:true}}));render();
    expect(host.querySelector('.versus [role=status]')?.textContent).toBe('Reconnecting');
    expect(button('Good luck!')?.disabled).toBe(true);
    act(()=>useGame.getState().set({duel:{...versus(),away:true}}));
    expect(host.querySelector('.versus [role=status]')?.textContent).toBe('Waiting for your opponent');
    act(()=>useGame.getState().set({duel:versus()}));
    expect(host.querySelector('.versus [role=status]')).toBeNull();
    expect(button('Good luck!')?.disabled).toBe(false);
  });
  it('offers an explicit rematch invitation without automatically requesting or paying for a rematch',()=>{
    act(()=>useGame.getState().set({screen:'result',duel:{...versus(),phase:'over',again:{open:true,wants:[false,false]},result:{won:true,reason:'score',reward:null}}}));
    render(true);
    expect(host.querySelector('.duel-result')).not.toBeNull();
    const chat=host.querySelector('.duel-result-messages button') as HTMLButtonElement;
    expect(chat).not.toBeNull();act(()=>chat.click());
    const invite=button('再戦しよう！');expect(invite).toBeDefined();expect(button('対戦ありがとう！')).toBeDefined();expect(button('よろしく！')).toBeUndefined();expect(button('負けないぞ！')).toBeUndefined();
    act(()=>invite!.click());expect(emote).toHaveBeenCalledWith(4,'rematch');expect(ctl.rematch).not.toHaveBeenCalled();
    act(()=>useGame.getState().set({emotes:[{i:4,at:1,preset:'goodGame'},{i:4,at:2,preset:'rematch'}]}));
    expect(host.querySelector('[data-message-side=me]')?.textContent).toContain('対戦ありがとう！');
    expect(host.querySelector('[data-message-side=them]')?.textContent).toContain('再戦しよう！');
  });
});
