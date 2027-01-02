import {afterAll,afterEach,beforeAll,expect,it,vi} from 'vitest';
import {PkWorld,initPhysics} from '../core/world';
import {HeaderDrill} from '../core/headerDrill';
import {GameController} from './controller';
import {useGame,type HeaderHud} from './store';
import {DEFAULTS} from '../storage/db';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,settings:DEFAULTS,graphicsLost:false}));
const setup=(prior:number|null)=>{
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false},storage={saveSettings:vi.fn()};
  const rand=vi.fn(()=>.5);
  const ctl=Object.assign(Object.create(GameController.prototype),{headerDrill:new HeaderDrill(world,{side:1,arrival:2,guard:0,corner:{swing:'out'}}),cornerStage:null,headerAcc:0,headerDirty:true,rand,view,audio:{play:vi.fn(),volumes:vi.fn()},hub:{},world,storage}) as GameController;
  const internal=ctl as unknown as {headerFrame(n:number):void;headerDrill:HeaderDrill};
  const h:HeaderHud={guarded:true,pace:1,freePace:1,phase:'ready',mode:'free',challenge:null,attempts:0,goals:0,fastAttempts:0,fastGoals:0,result:null,timingHint:null,contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false,corner:{side:1,finish:'header',struck:false}};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:h,settings:{...DEFAULTS,cornerBest:prior,guardedCrossBest:2}});
  return {ctl,storage,rand,frame:(n:number)=>internal.headerFrame(n),drill:()=>internal.headerDrill,hud:()=>useGame.getState().headerHud!};
};
it('lets the corner and finish change only before the strike and never re-aims a set',()=>{
  const {ctl,frame,drill,hud}=setup(null);
  ctl.selectCorner({side:-1,finish:'volley'});expect(hud().corner).toMatchObject({side:-1,finish:'volley'});expect(drill().technique).toBe('volley');expect(drill().serveFeed.side).toBe(-1);
  ctl.selectHeaderMode('volley');expect(hud().mode).toBe('free');
  ctl.serveHeader();expect(hud()).toMatchObject({phase:'cross',corner:{side:-1,struck:false}});
  ctl.selectCorner({side:1});expect(hud().corner!.side).toBe(-1);
  ctl.diveHeader(0);expect(hud().phase).toBe('cross');
  for(let i=0;i<15;i++)frame(.1);
  expect(hud().corner!.struck).toBe(true);ctl.diveHeader(0);expect(hud().phase).toBe('dive');
  ctl.interruptHeaderPractice();expect(hud()).toMatchObject({phase:'interrupted',corner:{struck:false}});
  ctl.selectHeaderMode('guardedSet');ctl.selectCorner({side:1});expect(hud().corner!.side).toBe(-1);
  expect(hud().guardedChallenge!.feeds.map(f=>f.side)).toEqual([-1,1,-1,1,-1]);
});
it.each([{prior:null,shoot:true},{prior:5,shoot:true},{prior:null,shoot:false}])('records the best of a completed five-corner set alone: %j',({prior,shoot})=>{
  const {ctl,storage,frame,drill,hud}=setup(prior);
  ctl.selectHeaderMode('guardedSet');
  const feeds=hud().guardedChallenge!.feeds;
  let goals=0;
  for(let i=0;i<5;i++){
    if(i===2)ctl.selectCorner({finish:'volley'});
    ctl.serveHeader();expect(drill().serveFeed).toBe(feeds[i]);expect(hud().corner!.side).toBe(feeds[i]!.side);
    frame(drill().arrivalAt-(i>=2?.38:.47));
    if(shoot)ctl.diveHeader(feeds[i]!.guard===1?-1:1);
    frame(8);
    goals+=Number(drill().result==='goal');
    expect(hud()).toMatchObject({phase:'result',guardedChallenge:{attempts:i+1,goals}});
    expect(useGame.getState().settings.cornerBest).toBe(i===4?Math.max(prior??0,goals):prior);
    expect(storage.saveSettings).toHaveBeenCalledTimes(i===4&&(prior===null||goals>prior)?1:0);
  }
  expect(goals).toBe(shoot?5:0);expect(useGame.getState().settings.guardedCrossBest).toBe(2);
  ctl.restartHeaderChallenge();expect(hud().guardedChallenge!.attempts).toBe(0);expect(hud().guardedChallenge!.feeds[0]!.side).toBe(feeds[0]!.side);
});
it.each(['header','volley'] as const)('counts a free corner finished with a %s under that finish only',finish=>{
  const {ctl,frame,drill,hud}=setup(null);
  if(finish==='volley')ctl.selectCorner({finish});
  ctl.serveHeader();frame(drill().arrivalAt-(finish==='volley'?.38:.47));ctl.diveHeader(drill().serveFeed.guard===1?-1:1);frame(8);
  const goal=Number(drill().result==='goal');
  expect(hud().phase).toBe('result');
  expect([hud().volleyAttempts??0,hud().volleyGoals??0]).toEqual(finish==='volley'?[1,goal]:[0,0]);
  expect([hud().attempts+hud().fastAttempts,hud().goals+hud().fastGoals]).toEqual(finish==='volley'?[0,0]:[1,goal]);
});
