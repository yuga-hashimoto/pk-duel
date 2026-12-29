import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {HeaderReplayBuffer} from './headerReplay';
import {useGame,type HeaderHud} from './store';
import {createPose} from '../core/pose';
import type {BallState} from '../core/types';
const ball=():BallState=>({pos:{x:0,y:1,z:8},vel:{x:0,y:0,z:-10},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});

afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,headerTimeline:null,graphicsLost:false}));

it('plays only captured header poses, never advances the scored drill, and restores the same result',()=>{
  const tape=new HeaderReplayBuffer(),pose=createPose(),b=ball();
  tape.record(0,pose,b,false,true);b.pos.x=4;tape.record(.8,pose,b,true,true);
  const drill={result:'goal',contact:{},tailActive:true,offPitch:createPose(),step:vi.fn(),serve:vi.fn(),interrupt:vi.fn()};
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn()},audio={play:vi.fn()};
  const controller=Object.assign(Object.create(GameController.prototype),{headerTape:tape,headerPlayback:null,headerDrill:drill,headerAcc:0,view,audio,outS:createPose(),ball:ball()}) as Pick<GameController,'startHeaderReplay'|'interruptHeaderPractice'|'serveHeader'|'retryHeader'|'selectHeaderMode'>&{headerFrame(real:number):void};
  const h:HeaderHud={pace:.75,freePace:.75,phase:'result',mode:'free',challenge:null,attempts:1,goals:1,fastAttempts:0,fastGoals:0,result:'goal',timingHint:null,contactLeadMs:450,goalLane:1,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:{...h,phase:'cross'}});
  controller.startHeaderReplay();expect(useGame.getState().headerHud?.replaying).toBe(false);
  useGame.getState().set({headerHud:h});controller.startHeaderReplay();
  expect(useGame.getState().headerHud).toEqual({...h,replaying:true});
  controller.headerFrame(.4);
  expect(view.pose).toHaveBeenCalledTimes(1);expect(view.pose.mock.calls[0]![2].pos.x).toBeCloseTo(1);
  expect(drill.step).not.toHaveBeenCalled();expect(audio.play).not.toHaveBeenCalled();
  controller.serveHeader();controller.retryHeader();controller.selectHeaderMode('target');
  expect(drill.serve).not.toHaveBeenCalled();expect(drill.interrupt).not.toHaveBeenCalled();
  controller.headerFrame(20);
  expect(useGame.getState().headerHud).toEqual(h);expect(drill.step).not.toHaveBeenCalled();
  controller.startHeaderReplay();controller.interruptHeaderPractice();
  expect(useGame.getState().headerHud).toEqual(h);expect(drill.interrupt).not.toHaveBeenCalled();
});

it('pauses on the exact contact sample, renders it once, then resumes the same recorded cursor without simulation',()=>{
  const tape=new HeaderReplayBuffer(),pose=createPose(),b=ball();
  tape.record(0,pose,b,false,true);b.pos.x=2;tape.record(.4,pose,b,true,true);b.pos.x=4;tape.record(.8,pose,b,true,true);
  const drill={result:'goal',contact:{},tailActive:true,offPitch:createPose(),step:vi.fn()};
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false};
  const c=Object.assign(Object.create(GameController.prototype),{headerTape:tape,headerPlayback:null,headerDrill:drill,headerAcc:0,view,audio:{},outS:createPose(),ball:ball()}) as Pick<GameController,'startHeaderReplay'|'jumpHeaderContact'|'toggleHeaderReplayPause'|'stopHeaderReplay'>&{headerFrame(real:number):void;headerPlayback:number|null};
  const h:HeaderHud={pace:.75,freePace:.75,phase:'result',mode:'free',challenge:null,attempts:1,goals:1,fastAttempts:0,fastGoals:0,result:'goal',timingHint:null,contactLeadMs:400,goalLane:0,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:h});
  c.startHeaderReplay();c.jumpHeaderContact();
  expect(c.headerPlayback).toBe(.4);expect(useGame.getState().headerHud?.replayPaused).toBe(true);
  c.headerFrame(.2);c.headerFrame(.2);c.headerFrame(.2);
  expect(c.headerPlayback).toBe(.4);expect(view.frame).toHaveBeenCalledTimes(1);
  expect(view.pose.mock.calls[0]![2].pos.x).toBe(2);
  expect(view.frame.mock.calls[0]![0].look.x).toBe(2);
  view.needsDraw=true;c.headerFrame(.2);view.needsDraw=false;
  expect(view.frame).toHaveBeenCalledTimes(2);
  c.toggleHeaderReplayPause();c.headerFrame(.2);
  expect(c.headerPlayback).toBeCloseTo(.5);expect(useGame.getState().headerHud?.replayPaused).toBe(false);
  expect(drill.step).not.toHaveBeenCalled();c.stopHeaderReplay();expect(useGame.getState().headerHud).toEqual(h);
});

it('jumps to the actual input of a missed header without inventing a contact or changing its score',()=>{
  const tape=new HeaderReplayBuffer(),pose=createPose(),b=ball();
  tape.record(0,pose,b,false,true);b.pos.x=2;tape.markInput(.3,pose,b);b.pos.x=4;tape.record(.8,pose,b,false,true);
  const drill={result:'noContact',contact:null,tailActive:false,offPitch:createPose(),step:vi.fn()};
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false};
  const c=Object.assign(Object.create(GameController.prototype),{headerTape:tape,headerPlayback:null,headerDrill:drill,headerAcc:0,view,audio:{},outS:createPose(),ball:ball()}) as Pick<GameController,'startHeaderReplay'|'canJumpHeaderInput'|'jumpHeaderInput'|'canJumpHeaderContact'|'toggleHeaderReplayPause'|'stopHeaderReplay'>&{headerFrame(real:number):void;headerPlayback:number|null};
  const h:HeaderHud={pace:.75,freePace:.75,phase:'result',mode:'free',challenge:null,attempts:1,goals:0,fastAttempts:0,fastGoals:0,result:'noContact',timingHint:'later',contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:h});
  expect(c.canJumpHeaderInput).toBe(false);c.jumpHeaderInput();expect(c.headerPlayback).toBeNull();
  c.startHeaderReplay();expect(c.canJumpHeaderInput).toBe(true);expect(c.canJumpHeaderContact).toBe(false);
  c.jumpHeaderInput();expect(c.headerPlayback).toBe(.3);expect(useGame.getState().headerHud?.replayPaused).toBe(true);
  c.headerFrame(.2);c.headerFrame(.2);
  expect(view.frame).toHaveBeenCalledTimes(1);expect(view.pose.mock.calls[0]![2].pos.x).toBe(2);
  expect(view.frame.mock.calls[0]![0].pos.x).toBe(6.3); // wide view shows the ball and player
  c.toggleHeaderReplayPause();c.headerFrame(.2);expect(c.headerPlayback).toBeCloseTo(.4);
  expect(drill.step).not.toHaveBeenCalled();c.stopHeaderReplay();expect(useGame.getState().headerHud).toEqual(h);
});

it('seeks the retained replay interval, pauses without stepping the drill, and clears the timeline on return',()=>{
  const tape=new HeaderReplayBuffer(),pose=createPose(),b=ball();
  tape.record(0,pose,b,false,true);b.pos.x=2;tape.markInput(.3,pose,b);b.pos.x=4;tape.record(.8,pose,b,false,true);
  const drill={result:'noContact',contact:null,tailActive:false,offPitch:createPose(),step:vi.fn()};
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false};
  const c=Object.assign(Object.create(GameController.prototype),{headerTape:tape,headerPlayback:null,headerDrill:drill,headerAcc:0,view,audio:{},outS:createPose(),ball:ball()}) as Pick<GameController,'startHeaderReplay'|'seekHeaderReplay'|'jumpHeaderInput'|'toggleHeaderReplayPause'|'stopHeaderReplay'>&{headerFrame(real:number):void;headerPlayback:number|null};
  const h:HeaderHud={pace:.75,freePace:.75,phase:'result',mode:'free',challenge:null,attempts:1,goals:0,fastAttempts:0,fastGoals:0,result:'noContact',timingHint:'later',contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false};
  const g=useGame.getState();g.set({screen:'headerPractice',graphicsLost:false,headerHud:h,headerTimeline:null});
  c.seekHeaderReplay(.4);expect(c.headerPlayback).toBeNull();
  c.startHeaderReplay();expect(useGame.getState().headerTimeline).toEqual({start:0,end:.8,current:0});
  c.headerFrame(.4);expect(useGame.getState().headerTimeline?.current).toBeCloseTo(.2);
  c.seekHeaderReplay(.55);expect(useGame.getState().headerTimeline?.current).toBe(.55);
  expect(useGame.getState().headerHud?.replayPaused).toBe(true);
  c.headerFrame(.2);c.headerFrame(.2);expect(c.headerPlayback).toBe(.55);
  expect(view.pose.mock.lastCall?.[2].pos.x).toBeCloseTo(3);
  c.seekHeaderReplay(NaN);expect(c.headerPlayback).toBe(.55);
  c.seekHeaderReplay(-2);expect(c.headerPlayback).toBe(0);
  c.seekHeaderReplay(3);expect(c.headerPlayback).toBe(.8);
  c.jumpHeaderInput();expect(useGame.getState().headerTimeline?.current).toBe(.3);
  c.toggleHeaderReplayPause();c.headerFrame(.4);expect(useGame.getState().headerTimeline?.current).toBeCloseTo(.5);
  c.headerFrame(2);expect(useGame.getState().headerTimeline).toBeNull();
  expect(useGame.getState().headerHud).toEqual(h);expect(drill.step).not.toHaveBeenCalled();
});
