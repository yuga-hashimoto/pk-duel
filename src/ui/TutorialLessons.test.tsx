// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useGame,emptyHud} from '../app/store';
import {COURSES} from '../app/scenarios';
import type {GameController} from '../app/controller';
import {Ctl} from './hooks';
import {Solo} from './Menus';

it('keeps the full tutorial shortcut and lets a player jump straight to a real individual lesson',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const startTutorial=vi.fn(),c={startTutorial} as unknown as GameController;
  useGame.getState().set({screen:'solo',tutorialPickerOpen:false,lang:'en',hud:{...emptyHud,device:'keyboard'}});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    act(()=>root.render(<Ctl.Provider value={c}><Solo/></Ctl.Provider>));
    const full=[...host.querySelectorAll<HTMLButtonElement>('.modes button')].find(b=>b.textContent==='Tutorial')!;
    act(()=>full.click());expect(startTutorial).toHaveBeenCalledWith('full');
    const toggle=host.querySelector<HTMLButtonElement>('.lesson-select-toggle')!;
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    act(()=>toggle.click());
    const lessons=host.querySelectorAll<HTMLButtonElement>('[data-lesson-step]');
    expect(lessons).toHaveLength(COURSES.full.length);
    expect(lessons[0]?.textContent).toContain('Demo');
    expect(lessons[4]?.textContent).toContain('Shooter');
    act(()=>lessons[8]!.click());expect(startTutorial).toHaveBeenLastCalledWith('full',8,true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    act(()=>toggle.click());expect(host.querySelector('[data-lesson-step]')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
