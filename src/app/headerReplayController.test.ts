import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {HeaderReplayBuffer} from './headerReplay';
import {useGame,type HeaderHud} from './store';
import {createPose} from '../core/pose';
import type {BallState} from '../core/types';
const ball=():BallState=>({pos:{x:0,y:1,z:8},vel:{x:0,y:0,z:-10},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});

afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,graphicsLost:false}));

it('plays only captured header poses, never advances the scored drill, and restores the same result',()=>{
  const tape=new HeaderReplayBuffer(),pose=createPose(),b=ball();
  tape.record(0,pose,b,false,true);b.pos.x=4;tape.record(.8,pose,b,true,true);
  const drill={result:'goal',contact:{},tailActive:true,offPitch:createPose(),step:vi.fn(),serve:vi.fn(),interrupt:vi.fn()};
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn()},audio={play:vi.fn()};
  const controller=Object.assign(Object.create(GameController.prototype),{headerTape:tape,headerPlayback:null,headerDrill:drill,headerAcc:0,view,audio,outS:createPose(),ball:ball()}) as Pick<GameController,'startHeaderReplay'|'interruptHeaderPractice'|'serveHeader'|'retryHeader'|'selectHeaderMode'>&{headerFrame(real:number):void};
  const h:HeaderHud={phase:'result',mode:'free',challenge:null,attempts:1,goals:1,result:'goal',timingHint:null,contactLeadMs:450,goalLane:1,replaying:false};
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
