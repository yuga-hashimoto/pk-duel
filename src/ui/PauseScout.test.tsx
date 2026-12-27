// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {useGame} from '../app/store';
import type {KickRecord} from '../core/types';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Pause} from './Hud';

let host:HTMLDivElement,root:Root;
const resume=vi.fn();
const ctl={resume,restart:vi.fn(),quit:vi.fn()} as unknown as GameController;
const click=(name:string)=>act(()=>[...host.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===name)!.click());
describe('paused opponent scouting',()=>{
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();const g=useGame.getState();
    g.set({lang:'en',screen:'play',paused:true,duel:null,records:[{mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'brandt',outcome:'goal',success:true} as KickRecord],hud:{...g.hud,mode:'shooter',role:'shooter',difficulty:'pro',opponent:'brandt'}});
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Pause/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
  it('shows the current CPU base tendencies without resuming the match',()=>{
    click('Scouting note');expect(host.querySelector('.opponent-scout')).not.toBeNull();
    expect(host.textContent).toContain('Dive early');expect(host.textContent).toContain('85%');
    expect(host.textContent).toContain('Base tendencies');expect(host.querySelector('.rival-history')?.textContent).toContain('1/1');expect(resume).not.toHaveBeenCalled();
    click('Back');expect(host.querySelector('.opponent-scout')).toBeNull();click('Resume');expect(resume).toHaveBeenCalledOnce();
  });
  it('does not display a scout for a missing opponent or tutorial',()=>{
    act(()=>useGame.getState().patchHud({opponent:'missing'}));expect(host.textContent).not.toContain('Scouting');
    act(()=>useGame.getState().patchHud({opponent:'brandt',mode:'tutorial'}));expect(host.textContent).not.toContain('Scouting');
  });
});
