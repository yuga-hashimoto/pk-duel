import {afterEach,describe,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame,type Duel} from './store';
import {STARTERS,STARTER_CARDS} from '../core/cards';

const players=[{id:'a',name:'A',rating:1000,squad:STARTERS,levels:STARTER_CARDS},{id:'b',name:'B',rating:1000,squad:STARTERS,levels:STARTER_CARDS}] as const;
const match={k:'match' as const,seat:0 as const,players,cpu:null,friendly:true,stake:0,now:0};
function fixture(phase:Duel['phase']){
  useGame.getState().set({duel:{phase,match,code:null,why:null,mode:'friend',away:false,broken:false,again:null,result:phase==='over'?{won:true,reason:'score',reward:null}:null},emotes:[null,null]});
  const link={client:{match,want:vi.fn()},broken:false,canSendRoom:true,emote:vi.fn(()=>true),leave:vi.fn()};
  const c=Object.assign(Object.create(GameController.prototype),{flow:{kind:'duel',link},stage:'menu',time:0,stamped:-Infinity,gestures:[null,null],audio:{play:vi.fn()},quickReply:null}) as GameController;
  return {c,link};
}
afterEach(()=>{vi.restoreAllMocks();useGame.getState().set({duel:null,emotes:[null,null]});});
describe('quick reactions outside active gameplay',()=>{
  it('uses the monotonic wall clock even when the game clock is frozen in menus',()=>{
    const {c,link}=fixture('versus'), clock=vi.spyOn(performance,'now').mockReturnValue(100);
    expect(c.emote(4,'goodGame')).toBe(false);expect(c.emote(0,'hello')).toBe(true);expect(c.emote(2,'challenge')).toBe(false);
    clock.mockReturnValue(1301);expect(c.emote(2,'challenge')).toBe(true);
    expect(link.emote.mock.calls).toEqual([[0,'hello'],[2,'challenge']]);
  });
  it('stores received text outside play without scheduling a body gesture',()=>{
    const {c,link}=fixture('over'), internal=c as unknown as {heard:(l:unknown,m:unknown)=>void;gestures:unknown[]};
    internal.heard(link,{k:'emote',seat:1,i:4,preset:'rematch'});
    expect(useGame.getState().emotes[1]).toMatchObject({i:4,preset:'rematch'});
    expect(internal.gestures).toEqual([null,null]);
    useGame.getState().set({duel:{...useGame.getState().duel!,again:{open:true,wants:[false,false]}}});
    expect(c.emote(4,'rematch')).toBe(true);
    useGame.getState().set({duel:{...useGame.getState().duel!,again:{open:false,wants:[false,false]}}});
    expect(c.emote(4,'rematch')).toBe(false);
  });
});

it('keeps result messages and cooldown across decorative replay cycles but clears on actually leaving',()=>{
  const {c}=fixture('over'),clear=vi.fn();
  const internal=c as unknown as {demo(keepMatchChat?:boolean):void;clearReactions():void};
  Object.assign(c,{clearReactions:clear,view:{only:vi.fn(),excite:vi.fn()},weather:vi.fn(),rand:()=>.42,build:vi.fn(),hub:{},audio:{rest:vi.fn(),setTension:vi.fn(),sing:vi.fn()}});
  internal.demo(true);expect(clear).not.toHaveBeenCalled();
  internal.demo();expect(clear).toHaveBeenCalledTimes(1);
});

it.each([null,1] as const)('cannot send a reaction after explicit opponent departure (CPU seat: %s)',(cpu)=>{
  const {c,link}=fixture('over'),ended={...match,cpu};
  Object.assign(link.client,{match:ended});
  useGame.getState().set({duel:{...useGame.getState().duel!,match:ended,again:{open:false,wants:[false,false],why:'left'}}});
  expect(c.emote(0,'hello')).toBe(false);expect(c.emote(4,'rematch')).toBe(false);
  expect(c.emote(4,'goodGame')).toBe(false);expect(c.emote(4)).toBe(false);expect(link.emote).not.toHaveBeenCalled();
});

it('cancels a pending AI reply and discards late network echoes after explicit departure',()=>{
  vi.useFakeTimers();
  try {
    const {c,link}=fixture('over'),cpuMatch={...match,cpu:1 as const};
    const internal=c as unknown as {heard:(l:unknown,m:unknown)=>void;quickReply:ReturnType<typeof setTimeout>|null};
    Object.assign(link.client,{match:cpuMatch});
    useGame.getState().set({duel:{...useGame.getState().duel!,match:cpuMatch,again:{open:true,wants:[false,false]}}});
    vi.spyOn(Math,'random').mockReturnValue(.1);
    expect(c.emote(4,'goodGame')).toBe(true);
    expect(internal.quickReply).not.toBeNull();
    internal.heard(link,{k:'emote',seat:0,i:4,preset:'goodGame'});const delivered=useGame.getState().emotes[0];
    internal.heard(link,{k:'again',open:false,wants:[false,false],why:'left'});
    expect(internal.quickReply).toBeNull();
    vi.runAllTimers();
    expect(useGame.getState().emotes[1]).toBeNull();
    internal.heard(link,{k:'emote',seat:1,i:4,preset:'goodGame'});
    internal.heard(link,{k:'emote',seat:0,i:4});
    expect(useGame.getState().emotes).toEqual([delivered,null]);
  } finally {vi.useRealTimers();}
});

it.each([undefined,'coins'] as const)('permits farewell chat on a connected CPU table after rematch timeout or insufficient coins (%s)',(why)=>{
  const {c,link}=fixture('over'),cpuMatch={...match,cpu:1 as const};
  Object.assign(link.client,{match:cpuMatch});
  useGame.getState().set({duel:{...useGame.getState().duel!,match:cpuMatch,again:{open:false,wants:[false,false],why}}});
  vi.spyOn(Math,'random').mockReturnValue(.99);
  const clock=vi.spyOn(performance,'now').mockReturnValue(100);
  expect(c.emote(4,'goodGame')).toBe(true);
  clock.mockReturnValue(1500);expect(c.emote(4,'rematch')).toBe(false);
  useGame.getState().set({duel:{...useGame.getState().duel!,broken:true}});
  expect(c.emote(4,'goodGame')).toBe(false);
  expect(link.emote.mock.calls).toEqual([[4,'goodGame']]);
});

it('allows a connected AI to acknowledge Good game without committing a rematch',()=>{
  vi.useFakeTimers();try{
    const {c,link}=fixture('over'),cpuMatch={...match,cpu:1 as const};
    Object.assign(link.client,{match:cpuMatch});
    const again={open:true,wants:[false,false] as [boolean,boolean]};
    useGame.getState().set({duel:{...useGame.getState().duel!,match:cpuMatch,again}});
    vi.spyOn(Math,'random').mockReturnValue(.1);
    expect(c.emote(4,'goodGame')).toBe(true);vi.runAllTimers();
    expect(useGame.getState().emotes[1]).toMatchObject({i:4,preset:'goodGame'});
    expect(useGame.getState().duel?.again).toEqual(again);
  }finally{vi.useRealTimers();}
});

it('does not send a rematch or invitation before confirmation, during connection loss, or after the local table closes',()=>{
  const {c,link}=fixture('over');
  const ready={open:true,wants:[false,false] as [boolean,boolean]};
  c.rematch(0);expect(link.client.want).not.toHaveBeenCalled();expect(c.emote(4,'rematch')).toBe(false);
  for(const state of [{broken:true},{away:true},{tableClosed:true},{again:{open:true,wants:[true,false] as [boolean,boolean]}}]){
    useGame.getState().set({duel:{...useGame.getState().duel!,broken:false,away:false,tableClosed:false,again:ready,...state}});
    c.rematch(0);expect(link.client.want).not.toHaveBeenCalled();
  }
  useGame.getState().set({duel:{...useGame.getState().duel!,broken:false,away:false,tableClosed:false,again:ready}});
  link.canSendRoom=false;c.rematch(0);expect(link.client.want).not.toHaveBeenCalled();
  link.canSendRoom=true;c.rematch(0);expect(link.client.want).toHaveBeenCalledExactlyOnceWith(0);
});
it('local departure cancels pending replies and ignores late table messages without fabricating an opponent departure',()=>{
  vi.useFakeTimers();try{
    const {c,link}=fixture('over'),cpuMatch={...match,cpu:1 as const};
    Object.assign(link.client,{match:cpuMatch});
    useGame.getState().set({duel:{...useGame.getState().duel!,match:cpuMatch,again:{open:true,wants:[false,false]}}});
    vi.spyOn(Math,'random').mockReturnValue(.1);
    expect(c.emote(4,'goodGame')).toBe(true);
    c.leaveTable();expect(link.leave).toHaveBeenCalledOnce();
    expect(useGame.getState().duel).toMatchObject({tableClosed:true,again:{open:false,wants:[false,false]}});
    expect(useGame.getState().duel?.again?.why).toBeUndefined();
    vi.runAllTimers();expect(useGame.getState().emotes[1]).toBeNull();
    const internal=c as unknown as {heard:(l:unknown,m:unknown)=>void};
    internal.heard(link,{k:'again',open:true,wants:[false,true]});
    internal.heard(link,{k:'emote',seat:1,i:4,preset:'goodGame'});
    expect(useGame.getState().duel?.again?.open).toBe(false);
    expect(useGame.getState().emotes[1]).toBeNull();
    expect(c.emote(4,'goodGame')).toBe(false);c.rematch(0);
    expect(link.client.want).not.toHaveBeenCalled();
  }finally{vi.useRealTimers();}
});
