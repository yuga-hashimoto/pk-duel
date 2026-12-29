import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {Group} from 'three';
import {GameController} from './controller';
import {useGame,type FreeKickHud} from './store';
import {DEFAULTS} from '../storage/db';
import {FreeKickDrill,FREE_KICK_DEFAULT} from '../core/freeKickDrill';
import {FreeKickReplay} from './freeKickReplay';
import {initPhysics} from '../core/world';
import {createFreeKickWall} from '../render/freeKickWall';
import {beginFreeKickChallenge} from '../core/freeKickChallenge';
beforeAll(initPhysics);
afterEach(()=>useGame.getState().set({screen:'title',freeKickHud:null,freeKickTimeline:null,settings:DEFAULTS,graphicsLost:false}));
it('prepares the committed world before every challenge shot, keeps free totals and prevents replay or interruptions counting again',()=>{
  const d=new FreeKickDrill(),wall=createFreeKickWall(d.setup.wall),scene=new Group();scene.add(wall.root);
  const view={scene,aspect:1.6,needsDraw:false,resetBall:vi.fn(),cheer:vi.fn(),pose:vi.fn(),frame:vi.fn()};
  const ctl=Object.assign(Object.create(GameController.prototype),{freeKickDrill:d,freeKickWall:wall,freeKickTape:new FreeKickReplay(),freeKickAcc:0,freeKickDirty:true,rand:()=>.5,view,audio:{play:vi.fn()}}) as GameController;
  const state=()=>useGame.getState().freeKickHud!,drill=()=>(ctl as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill,frame=(n:number)=>(ctl as unknown as {freeKickFrame(n:number):void}).freeKickFrame(n);
  const h:FreeKickHud={position:'center',phase:'ready',time:d.time,armed:false,released:false,attempts:3,goals:2,result:null,replaying:false,replayPaused:false,mode:'free',freePosition:'center',challenge:null};
  useGame.getState().set({screen:'freeKickPractice',freeKickHud:h,settings:DEFAULTS,graphicsLost:false});
  try{
    ctl.selectFreeKickMode('challenge');const set=beginFreeKickChallenge(()=>.5);
    expect(state()).toMatchObject({mode:'challenge',position:set.positions[0],challenge:set});
    ctl.selectFreeKickPosition('right');expect(state().position).toBe(set.positions[0]);
    let goals=0;
    for(let i=0;i<5;i++){
      const spot=set.positions[i]!;
      expect(state().position).toBe(spot);expect(drill().position).toBe(spot);
      expect(drill().ball.pos).toEqual(drill().setup.spot);
      expect(scene.children.filter(c=>c.name==='free-kick-wall')).toHaveLength(1);
      const opt={...FREE_KICK_DEFAULT,lane:-1 as const,height:'high' as const,power:.25,curve:-1 as const};
      ctl.beginFreeKick(opt);frame(.2);ctl.interruptFreeKickPractice();expect(state().challenge?.attempts).toBe(i);expect(state().position).toBe(spot);
      ctl.beginFreeKick(opt);
      for(let j=0;j<600&&drill().phase!=='result';j++){if(i!==1&&drill().phase==='runup'&&drill().time>=-.12&&!drill().released)ctl.releaseFreeKick();frame(1/120);}
      expect(drill().result).not.toBeNull();goals+=Number(drill().result?.outcome==='goal');
      expect(state()).toMatchObject({phase:'result',attempts:3,goals:2,challenge:{attempts:i+1,goals}});
      expect(state().challenge?.history[i]).toBe(drill().result?.outcome);
      ctl.beginFreeKick(opt);expect(state().phase).toBe('result');
      ctl.startFreeKickReplay();expect(state().replaying).toBe(true);ctl.stopFreeKickReplay();
      expect(state().challenge?.attempts).toBe(i+1);
      if(i<4)ctl.advanceFreeKickChallenge();
    }
    expect(goals).toBeGreaterThan(0);
    ctl.selectFreeKickMode('free');expect(state()).toMatchObject({position:'center',attempts:3,goals:2,mode:'free'});
    ctl.selectFreeKickMode('challenge');expect(state().challenge?.attempts).toBe(5);
    ctl.advanceFreeKickChallenge();expect(state()).toMatchObject({phase:'ready',challenge:{attempts:0,goals:0}});
    expect(useGame.getState().settings).toBe(DEFAULTS);
  }finally{(ctl as unknown as {disposeFreeKick():void}).disposeFreeKick();}
});
