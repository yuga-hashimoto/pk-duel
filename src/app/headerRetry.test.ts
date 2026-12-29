import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame,type HeaderHud} from './store';
import {beginHeaderTarget,recordHeaderTarget} from '../core/headerTarget';

function setUp(mode:HeaderHud['mode']='free',phase:HeaderHud['phase']='result',graphicsLost=false){
  const run=recordHeaderTarget(beginHeaderTarget(()=>.5),'goal',{x:0,y:1});
  const serve=vi.fn(),rand=vi.fn().mockReturnValueOnce(.3).mockReturnValueOnce(.7);
  const controller=Object.assign(Object.create(GameController.prototype),{
    headerDrill:{serve,result:phase==='result'?'noContact':null},headerAcc:2,headerDirty:false,rand,
    view:{resetBall:vi.fn(),cheer:vi.fn()},
  }) as GameController;
  const hud:HeaderHud={pace:.75,freePace:.75,phase,mode,challenge:run,attempts:2,goals:1,fastAttempts:0,fastGoals:0,result:phase==='result'?'noContact':null,timingHint:phase==='result'?'later':null,contactLeadMs:null,goalLane:null,guardedReview:null,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost,headerHud:hud});
  return {controller,serve,rand,hud};
}
afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,graphicsLost:false}));

it('retries only a judged free cross with its original feed and no new random draw',()=>{
  const {controller,serve,rand,hud}=setUp();
  controller.retryHeader();
  expect(serve).toHaveBeenCalledExactlyOnceWith();
  expect(rand).not.toHaveBeenCalled();
  expect(useGame.getState().headerHud).toEqual({...hud,phase:'cross',result:null,timingHint:null});
  // A second press during the live cross is ignored.
  controller.retryHeader();expect(serve).toHaveBeenCalledTimes(1);
});

it('never repeats a target challenge cross, incomplete cross or unavailable rendering',()=>{
  for(const [mode,phase,lost] of [
    ['target','result',false],['free','ready',false],['free','interrupted',false],['free','cross',false],['free','result',true],
  ] as const){
    const {controller,serve,rand,hud}=setUp(mode,phase,lost);
    controller.retryHeader();
    expect(serve).not.toHaveBeenCalled();expect(rand).not.toHaveBeenCalled();
    expect(useGame.getState().headerHud).toBe(hud);
  }
});

it('normal serve still samples a new side and timing without changing existing scores',()=>{
  const {controller,serve,rand,hud}=setUp();
  controller.serveHeader();
  expect(rand).toHaveBeenCalledTimes(2);expect(serve).toHaveBeenCalledExactlyOnceWith({side:-1,arrival:1.25+.7*.4});
  expect(useGame.getState().headerHud).toEqual({...hud,phase:'cross',result:null,timingHint:null});
});

it('clears the previous judged contact report on a fresh or repeated cross',()=>{
  for(const action of ['retryHeader','serveHeader'] as const){
    const {controller,hud}=setUp();
    useGame.getState().set({headerHud:{...hud,result:'goal',timingHint:null,contactLeadMs:450,goalLane:1,guardedReview:{keeper:-1,aim:1}}});
    controller[action]();
    expect(useGame.getState().headerHud).toMatchObject({phase:'cross',result:null,timingHint:null,contactLeadMs:null,goalLane:null,guardedReview:null,attempts:2,goals:1});
  }
});

it('sets the pace for the next free cross without changing the judged result or retry feed',()=>{
  const {controller,serve,rand,hud}=setUp();
  controller.selectHeaderPace(1);
  expect(useGame.getState().headerHud).toEqual({...hud,freePace:1});
  expect(serve).not.toHaveBeenCalled();
  controller.retryHeader();
  expect(serve).toHaveBeenCalledExactlyOnceWith();expect(rand).not.toHaveBeenCalled();
  expect(useGame.getState().headerHud).toMatchObject({phase:'cross',pace:1,freePace:1,attempts:2,goals:1});
  controller.selectHeaderPace(.75);
  expect(useGame.getState().headerHud).toMatchObject({pace:1,freePace:1,phase:'cross'});
});

it('never changes the selected pace during a challenge, replay or unjudged cross',()=>{
  for(const [mode,phase,lost,replaying] of [
    ['target','ready',false,false],['free','cross',false,false],['free','dive',false,false],['free','contact',false,false],['free','result',false,true],['free','ready',true,false],
  ] as const){
    const {controller,hud}=setUp(mode,phase,lost);
    const before={...hud,replaying};useGame.getState().set({headerHud:before});
    controller.selectHeaderPace(1);
    expect(useGame.getState().headerHud).toBe(before);
  }
});
