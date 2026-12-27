import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameplayFrameMeter } from '../render/frameMeter';
import { GameController } from './controller';
import { useGame, type Screen } from './store';

function setup(tier: 'low' | 'medium' | 'high' = 'low', screen: Screen = 'solo', stage = 'menu') {
  const view = { tier, needsDraw: false };
  const render = vi.fn(() => { view.needsDraw = false; }), hub = {suspended:false,poll:vi.fn()};
  const controller = { frameMeter:new GameplayFrameMeter(),view, render, sim:{}, hub, stage, flow:null, last:0, time:0, stageT:0, restedMenu:null, restedShake:null, shakeEnabled:true, reducedMotion:{matches:false}, pace:1,
    focus:vi.fn(), simulate:vi.fn(), showFrame:vi.fn(), duelFrame:vi.fn() };
  useGame.getState().set({ screen, paused:false });
  const frame = (now:number) => GameController.prototype.frame.call(controller as unknown as GameController, now);
  return { controller, frame, render, view, hub };
}
afterEach(() => useGame.getState().set({screen:'title',paused:false}));
describe('low quality menu resting', () => {
  it('draws once on entering a low-quality menu, then polls input without any simulation or drawing', () => {
    const {controller,frame,render,hub}=setup();
    frame(16);frame(32);frame(48);
    expect(render).toHaveBeenCalledExactlyOnceWith(0,0);
    expect(controller.simulate).not.toHaveBeenCalled();
    expect(controller.time).toBe(0);
    expect(controller.stageT).toBe(0);
    expect(hub.poll).toHaveBeenCalledTimes(3);
  });
  it('redraws after resize or on a new menu, then rests again', () => {
    const {frame,render,view}=setup();
    frame(16);view.needsDraw=true;frame(32);frame(48);
    expect(render).toHaveBeenCalledTimes(2);
    useGame.getState().set({screen:'stats'});frame(64);frame(80);
    expect(render).toHaveBeenCalledTimes(3);
  });
  it('redraws once when the effective camera shake setting or OS preference changes', () => {
    const {frame,render,controller}=setup('low','settings');
    frame(16);frame(32);
    expect(render).toHaveBeenCalledTimes(1);
    controller.shakeEnabled=false;
    frame(48);frame(64);
    expect(render).toHaveBeenCalledTimes(2);
    controller.shakeEnabled=true;
    frame(80);frame(96);
    expect(render).toHaveBeenCalledTimes(3);
    expect(controller.simulate).not.toHaveBeenCalled();
  });
  it('does not idle the animated title, showcase, gameplay, or other quality tiers', () => {
    const title=setup('low','title');title.frame(16);title.frame(32);
    expect(title.controller.simulate).toHaveBeenCalledTimes(2);
    const normal=setup('medium','settings');normal.frame(16);normal.frame(32);
    expect(normal.controller.simulate).toHaveBeenCalledTimes(2);
    const show=setup('low','team','show');show.frame(16);show.frame(32);
    expect(show.controller.showFrame).toHaveBeenCalledTimes(2);
    const live=setup('low','play','live');live.frame(16);live.frame(32);
    expect(live.controller.simulate).toHaveBeenCalledTimes(2);
  });
  it('honors reduced motion on the title and high-quality menus without freezing live play',()=>{
    const title=setup('high','title');title.controller.reducedMotion.matches=true;
    title.frame(16);title.frame(32);title.frame(48);
    expect(title.render).toHaveBeenCalledExactlyOnceWith(0,0);
    expect(title.controller.simulate).not.toHaveBeenCalled();
    title.controller.reducedMotion.matches=false;title.frame(64);title.frame(80);
    expect(title.controller.simulate).toHaveBeenCalledTimes(2);
    const menu=setup('medium','settings');menu.controller.reducedMotion.matches=true;menu.frame(16);menu.frame(32);
    expect(menu.render).toHaveBeenCalledExactlyOnceWith(0,0);
    const live=setup('high','play','live');live.controller.reducedMotion.matches=true;live.frame(16);live.frame(32);
    expect(live.controller.simulate).toHaveBeenCalledTimes(2);
  });
  it('keeps a reduced-motion card showcase still, but redraws on a new picture and resumes when preference changes',()=>{
    const show=setup('high','team','show');show.controller.reducedMotion.matches=true;
    show.frame(16);show.frame(32);
    expect(show.controller.showFrame).not.toHaveBeenCalled();
    expect(show.render).toHaveBeenCalledExactlyOnceWith(0,0);
    show.view.needsDraw=true;show.frame(48);show.frame(64);
    expect(show.render).toHaveBeenCalledTimes(2);
    show.controller.reducedMotion.matches=false;show.frame(80);show.frame(96);
    expect(show.controller.showFrame).toHaveBeenCalledTimes(2);
  });
  it('returns from a long menu stay to live play without a large elapsed time', () => {
    const {controller,frame,render}=setup();
    frame(16);frame(10016);frame(20016);
    controller.stage='live';useGame.getState().set({screen:'play'});
    frame(20032);
    expect(controller.simulate).toHaveBeenCalledExactlyOnceWith(20032,0.016);
    expect(render).toHaveBeenLastCalledWith(0.016,0.016);
    expect(controller.time).toBeCloseTo(.016);
  });
});
