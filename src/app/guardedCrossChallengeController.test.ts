import {afterAll,afterEach,beforeAll,expect,it,vi} from 'vitest';
import {HeaderDrill} from '../core/headerDrill';
import {PkWorld,initPhysics} from '../core/world';
import {GameController} from './controller';
import {useGame,type HeaderHud} from './store';
import {DEFAULTS} from '../storage/db';
import {beginGuardedCrossChallenge} from '../core/guardedCrossChallenge';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,settings:DEFAULTS,graphicsLost:false}));
it('runs five real guarded crosses at full speed, preserves feeds on interruption and never changes the free score or target best',()=>{
  const drill=new HeaderDrill(world,{side:1,arrival:1.4,guard:0});
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false};
  const rand=vi.fn(()=>.5),storage={saveSettings:vi.fn()};
  const ctl=Object.assign(Object.create(GameController.prototype),{headerDrill:drill,headerAcc:0,headerDirty:true,rand,view,audio:{play:vi.fn()},world,storage}) as GameController;
  const frame=(real:number)=>(ctl as unknown as {headerFrame(n:number):void}).headerFrame(real);
  const h:HeaderHud={guarded:true,pace:.75,freePace:.75,phase:'ready',mode:'free',challenge:null,attempts:2,goals:1,fastAttempts:3,fastGoals:2,result:null,timingHint:null,contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:h,settings:DEFAULTS});
  ctl.selectHeaderMode('guardedSet');
  const expected=beginGuardedCrossChallenge(()=>.5);
  expect(useGame.getState().headerHud).toMatchObject({mode:'guardedSet',pace:1,guardedChallenge:expected});
  const draws=rand.mock.calls.length;
  ctl.serveHeader();frame(.2);const ball={...drill.ball.pos},keeper=[...drill.keeperPose.root];
  ctl.interruptHeaderPractice();expect(useGame.getState().headerHud?.guardedChallenge?.attempts).toBe(0);
  ctl.serveHeader();frame(.2);expect(drill.ball.pos).toEqual(ball);expect(drill.keeperPose.root).toEqual(keeper);expect(rand).toHaveBeenCalledTimes(draws);
  ctl.interruptHeaderPractice();
  let goals=0;
  for(let i=0;i<5;i++){
    const feed=expected.feeds[i]!;
    ctl.serveHeader();frame(feed.arrival-.47);
    if(i!==1)ctl.diveHeader(feed.guard===1?-1:1);
    frame(6);
    expect(drill.result).not.toBeNull();goals+=Number(drill.result==='goal');
    expect(useGame.getState().headerHud).toMatchObject({phase:'result',attempts:2,goals:1,fastAttempts:3,fastGoals:2,guardedChallenge:{attempts:i+1,goals}});
    frame(0);expect(useGame.getState().headerHud?.guardedChallenge?.attempts).toBe(i+1);
    ctl.retryHeader();expect(useGame.getState().headerHud?.phase).toBe('result');
  }
  expect(goals).toBeGreaterThan(0);expect(useGame.getState().headerHud?.guardedChallenge?.history[1]).toBe('noContact');
  expect(rand).toHaveBeenCalledTimes(draws);
  ctl.serveHeader();expect(useGame.getState().headerHud?.phase).toBe('result');
  expect(useGame.getState().settings).toBe(DEFAULTS);expect(storage.saveSettings).not.toHaveBeenCalled();
  ctl.selectHeaderMode('free');expect(useGame.getState().headerHud).toMatchObject({mode:'free',pace:.75,attempts:2,fastAttempts:3});
  ctl.selectHeaderMode('guardedSet');expect(useGame.getState().headerHud?.guardedChallenge?.attempts).toBe(5);
  ctl.restartHeaderChallenge();expect(useGame.getState().headerHud?.guardedChallenge?.attempts).toBe(0);
});
