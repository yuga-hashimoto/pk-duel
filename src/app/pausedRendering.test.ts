import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameplayFrameMeter } from '../render/frameMeter';
import { GameController } from './controller';
import { emptyHud, useGame } from './store';

function setup(kind: 'match' | 'duel' | 'practice' = 'match', stage: 'live' | 'replay' = 'live') {
  const view = { needsDraw: false };
  const render = vi.fn(() => { view.needsDraw = false; }), playReplay = vi.fn((_real:number) => { void _real; view.needsDraw = false; });
  const hub = { suspended: false, poll: vi.fn() }, duelFrame = vi.fn();
  const controller = { frameMeter:new GameplayFrameMeter(),view, sim: {}, hub, render, playReplay, duelFrame, flow: { kind }, stage, last: 0, time: 0, stageT: 0 };
  const frame = (now: number) => GameController.prototype.frame.call(controller as unknown as GameController, now);
  useGame.getState().set({ paused: true, screen: 'play' });
  return { controller, frame, view, render, playReplay, duelFrame, hub };
}
afterEach(() => useGame.getState().set({ paused: false, screen: 'title',hud:emptyHud,graphicsLost:false }));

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
  it('rests a paused practice replay after a single redraw but still accepts menu input and seeks',()=>{
    const {frame,controller,hub,playReplay,view}=setup('practice','replay');
    const c=Object.assign(controller,{reviewPaused:true,replayT:-.25,reviewAngle:'strike',shakeEnabled:true,focus:vi.fn(),restedReview:null});
    useGame.getState().set({paused:false,screen:'play'});
    frame(16);frame(32);frame(48);
    expect(playReplay).toHaveBeenCalledExactlyOnceWith(0);expect(c.time).toBe(0);expect(c.stageT).toBe(0);expect(hub.poll).toHaveBeenCalledTimes(3);expect(hub.suspended).toBe(false);
    c.replayT=-.1;frame(64);frame(80);expect(playReplay).toHaveBeenCalledTimes(2);
    c.reviewAngle='net';frame(96);frame(112);expect(playReplay).toHaveBeenCalledTimes(3);
    view.needsDraw=true;frame(128);frame(144);expect(playReplay).toHaveBeenCalledTimes(4);
    c.shakeEnabled=false;frame(160);frame(176);expect(playReplay).toHaveBeenCalledTimes(5);
    c.reviewPaused=false;frame(192);expect(playReplay).toHaveBeenCalledTimes(6);expect(playReplay.mock.lastCall?.[0]).toBeGreaterThan(0);
    c.reviewPaused=true;frame(208);frame(224);expect(playReplay).toHaveBeenCalledTimes(7);
  });
  it('redraws a frozen replay only when effective marker visibility changes',()=>{
    const {frame,controller,playReplay}=setup('practice','replay');
    Object.assign(controller,{reviewPaused:true,replayT:-.25,reviewAngle:'strike',shakeEnabled:true,restedReview:null});
    useGame.getState().set({paused:false,screen:'play',hud:{...emptyHud,reviewMarks:true,reviewHidden:false}});
    frame(16);frame(32);expect(playReplay).toHaveBeenCalledTimes(1);
    useGame.getState().patchHud({reviewHidden:true});frame(48);frame(64);expect(playReplay).toHaveBeenCalledTimes(2);
    useGame.getState().patchHud({reviewMarks:false});frame(80);expect(playReplay).toHaveBeenCalledTimes(2);
    useGame.getState().patchHud({reviewHidden:false});frame(96);expect(playReplay).toHaveBeenCalledTimes(2);
    useGame.getState().patchHud({reviewMarks:true});frame(112);frame(128);expect(playReplay).toHaveBeenCalledTimes(3);
    expect(playReplay.mock.calls.every(([t])=>t===0)).toBe(true);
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

it('does not submit a paused frame while graphics are unavailable; restoration redraws only when invalidated',()=>{
  const {frame,render,view}=setup('match','live');
  useGame.getState().set({graphicsLost:true});
  view.needsDraw=true;frame(16);frame(32);
  expect(render).not.toHaveBeenCalled();
  useGame.getState().set({graphicsLost:false});
  frame(48);frame(64);expect(render).toHaveBeenCalledExactlyOnceWith(0,0);
});

it('feeds adaptive resolution only continuous live intervals, not paused gaps or capped simulation time',()=>{
  const {frame,controller,view}=setup('match','live');
  const sampleResolution=vi.fn();
  Object.assign(view,{sampleResolution});
  Object.assign(controller,{sim:{phase:'runup'},focus:vi.fn(),simulate:vi.fn(),pace:1});
  useGame.getState().set({paused:false,screen:'play'});
  frame(16);frame(49);
  useGame.getState().set({paused:true});frame(4000);
  useGame.getState().set({paused:false});frame(4001);frame(4034);
  frame(5000); // raw 966 ms, not the 100 ms cap used for simulation
  expect(sampleResolution.mock.calls.map(([seconds])=>Math.round(seconds*1000))).toEqual([33,33,966]);
});
