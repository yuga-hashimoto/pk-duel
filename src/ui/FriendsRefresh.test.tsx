// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {FriendList} from '../core/account';
import {useGame} from '../app/store';
import {useClub} from '../app/club';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Lobby} from './Online';

const incoming:FriendList={visible:true,rows:[{id:'alice',name:'Alice',state:'incoming',available:false}]};
const accepted:FriendList={visible:true,rows:[{id:'alice',name:'Alice',state:'friend',available:true}]};
function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}
describe('friend list refresh',()=>{
  let host:HTMLDivElement,root:Root;
  const friends=vi.fn<()=>Promise<FriendList>>(),friendAction=vi.fn<(id:string,action:string)=>Promise<FriendList>>();
  const ctl={club:{friends,friendAction},cancelSeek:vi.fn()} as unknown as GameController;
  const render=()=>act(async()=>root.render(<Ctl.Provider value={ctl}><Lobby/></Ctl.Provider>));
  const list=()=>host.querySelector('.history')!;
  const refresh=()=>act(async()=>{vi.advanceTimersByTime(5000);});
  beforeEach(()=>{
    vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
    friends.mockReset();friendAction.mockReset();
    useClub.getState().set({net:'online'});useGame.getState().set({lang:'en',screen:'lobby',duel:null});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.useRealTimers();vi.unstubAllGlobals();useClub.getState().set({net:'idle'});});
  it('clears a transient network warning after a successful refresh',async()=>{
    friends.mockRejectedValueOnce(new Error('temporary')).mockResolvedValue(accepted);
    await render();expect(list().querySelector('[role="alert"]')?.textContent).toBe('Network error');
    await refresh();expect(list().textContent).toContain('Alice');expect(list().querySelector('[role="alert"]')).toBeNull();
  });
  it('does not overwrite an accepted friend with an earlier poll response',async()=>{
    const stale=deferred<FriendList>();friends.mockResolvedValueOnce(incoming).mockReturnValueOnce(stale.promise);
    friendAction.mockResolvedValue(accepted);
    await render();await refresh();
    const accept=[...list().querySelectorAll('button')].find(b=>b.textContent==='Accept')!;
    await act(async()=>accept.click());expect(friendAction).toHaveBeenCalledWith('alice','accept');
    expect(list().textContent).not.toContain('Accept');
    await act(async()=>stale.resolve(incoming));expect(list().textContent).not.toContain('Accept');
    expect(list().textContent).toContain('Alice');
  });
  it('does not start overlapping periodic reads while a slow request is still outstanding',async()=>{
    const initial=deferred<FriendList>();friends.mockReturnValueOnce(initial.promise).mockResolvedValue(accepted);
    await render();await refresh();await refresh();expect(friends).toHaveBeenCalledTimes(1);
    await act(async()=>initial.resolve(accepted));await refresh();expect(friends).toHaveBeenCalledTimes(2);
  });
});
