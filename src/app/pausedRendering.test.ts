import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameplayFrameMeter } from '../render/frameMeter';
import { GameController } from './controller';
import { useGame } from './store';

function setup(kind: 'match' | 'duel' = 'match', stage: 'live' | 'replay' = 'live') {
  const view = { needsDraw: false };
  const render = vi.fn(() => { view.needsDraw = false; }), playReplay = vi.fn(() => { view.needsDraw = false; });
  const hub = { suspended: false, poll: vi.fn() }, duelFrame = vi.fn();
  const controller = { frameMeter:new GameplayFrameMeter(),view, sim: {}, hub, render, playReplay, duelFrame, flow: { kind }, stage, last: 0, time: 0, stageT: 0 };
  const frame = (now: number) => GameController.prototype.frame.call(controller as unknown as GameController, now);
  useGame.getState().set({ paused: true, screen: 'play' });
  return { controller, frame, view, render, playReplay, duelFrame, hub };
}
afterEach(() => useGame.getState().set({ paused: false, screen: 'title' }));

describe('paused rendering', () => {
  it('keeps the last displayed frame and polls controls, without rendering or advancing time', () => {
    const { frame, render, hub, controller } = setup();
    frame(16); frame(32); frame(48);
    expect(render).not.toHaveBeenCalled();
    expect(hub.poll).toHaveBeenCalledTimes(3);
    expect(hub.suspended).toBe(true);
    expect(controller.time).toBe(0);
    expect(controller.stageT).toBe(0);
  });
  it('redraws exactly when invalidated, at zero simulation time, then rests again', () => {
    const { frame, render, view } = setup();
    frame(16);
    view.needsDraw = true;
    frame(32); frame(48); frame(64);
    expect(render).toHaveBeenCalledExactlyOnceWith(0, 0);
  });
  it('keeps the selected replay frame and angle on a paused resize', () => {
    const { frame, render, playReplay, view } = setup('match', 'replay');
    frame(16);
    view.needsDraw = true;
    frame(32); frame(48);
    expect(render).not.toHaveBeenCalled();
    expect(playReplay).toHaveBeenCalledExactlyOnceWith(0);
  });
  it('never freezes an online duel while its menu is open', () => {
    const { frame, duelFrame, controller, hub } = setup('duel');
    frame(16); frame(32);
    expect(duelFrame).toHaveBeenCalledTimes(2);
    expect(controller.time).toBeGreaterThan(0);
    expect(hub.suspended).toBe(true);
  });
});

it('does not advance offline time or physics on the same frame that controller input opens pause',()=>{
  const {frame,controller,hub,render}=setup('match','live');
  const simulate=vi.fn(),focus=vi.fn();
  Object.assign(controller,{focus,simulate});useGame.getState().set({paused:false,screen:'play'});
  hub.poll.mockImplementation(()=>useGame.getState().set({paused:true}));
  frame(16);
  expect(simulate).not.toHaveBeenCalled();expect(focus).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();expect(controller.time).toBe(0);expect(controller.stageT).toBe(0);
});
it('continues a duel frame despite a local pause request from input',()=>{
  const {frame,controller,hub,duelFrame}=setup('duel','live');
  useGame.getState().set({paused:false,screen:'play'});
  hub.poll.mockImplementation(()=>useGame.getState().set({paused:true}));
  frame(16);expect(duelFrame).toHaveBeenCalledTimes(1);expect(controller.stageT).toBeGreaterThan(0);
});
