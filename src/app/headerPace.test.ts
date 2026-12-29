import {afterAll,afterEach,beforeAll,expect,it,vi} from 'vitest';
import {HeaderDrill,HEADER_PRACTICE_PACE} from '../core/headerDrill';
import {DT} from '../core/constants';
import {PkWorld,initPhysics} from '../core/world';
import {GameController} from './controller';
import {useGame,type HeaderHud} from './store';
import {DEFAULTS} from '../storage/db';
import {beginHeaderTarget} from '../core/headerTarget';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,settings:DEFAULTS,graphicsLost:false}));

it('advances the actual fixed-step simulation at full speed only for the selected free cross',()=>{
  const drill=new HeaderDrill(world,{side:1,arrival:1.4});
  const view={aspect:1.6,pose:vi.fn(),frame:vi.fn(),resetBall:vi.fn(),cheer:vi.fn(),needsDraw:false};
  const ctl=Object.assign(Object.create(GameController.prototype),{headerDrill:drill,headerAcc:0,headerDirty:true,rand:()=>.5,view,audio:{play:vi.fn()},world}) as GameController&{manualFrame(real:number):void};
  Object.assign(ctl,{manualFrame:(real:number)=>(ctl as unknown as {headerFrame(n:number):void}).headerFrame(real)});
  const hud:HeaderHud={pace:.75,freePace:.75,phase:'ready',mode:'free',challenge:null,attempts:0,goals:0,fastAttempts:0,fastGoals:0,result:null,timingHint:null,contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,headerHud:hud,settings:DEFAULTS});
  ctl.selectHeaderPace(1);ctl.serveHeader();ctl.manualFrame(.4);
  expect(drill.time).toBeCloseTo(.4,1);expect(Math.abs(drill.time-.4)).toBeLessThanOrEqual(DT+.001);
  expect(view.frame.mock.lastCall?.[2]).toBe(.4);
  ctl.interruptHeaderPractice();ctl.selectHeaderMode('target');
  expect(useGame.getState().headerHud?.challenge).toEqual(beginHeaderTarget(()=>.5));
  ctl.serveHeader();ctl.manualFrame(.4);
  expect(Math.abs(drill.time-.4*HEADER_PRACTICE_PACE)).toBeLessThanOrEqual(DT+.001);
  expect(view.frame.mock.lastCall?.[2]).toBeCloseTo(.4*HEADER_PRACTICE_PACE);
  ctl.interruptHeaderPractice();ctl.selectHeaderMode('free');ctl.serveHeader();ctl.manualFrame(.4);
  expect(Math.abs(drill.time-.4)).toBeLessThanOrEqual(DT+.001);
  expect(useGame.getState().settings).toBe(DEFAULTS);
});
