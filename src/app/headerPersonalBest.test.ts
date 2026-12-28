import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';
import {DEFAULTS} from '../storage/db';
import {beginHeaderTarget,recordHeaderTarget} from '../core/headerTarget';
import type {HeaderResult} from '../core/headerDrill';

function setUp(best:number|null,hits:number,attempts:number,mode:'free'|'target',result:HeaderResult){
  let run=beginHeaderTarget(()=>.5);
  for(let i=0;i<attempts;i++)run=recordHeaderTarget(run,i<hits?'goal':'noContact',{x:2.35*run.lanes[i]!,y:1});
  const storage={saveSettings:vi.fn(async()=>{})};
  const controller=Object.assign(Object.create(GameController.prototype),{
    headerDrill:{result,tailActive:false,contact:result==='goal'},headerAcc:0,
    world:{crossing:{x:2.35*(run.lanes[run.attempts]??0),y:1}},
    view:{aspect:1.6,pose:vi.fn(),frame:vi.fn(),cheer:vi.fn()},audio:{play:vi.fn(),volumes:vi.fn()},hub:{},storage,
  }) as {headerFrame(real:number):void};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,settings:{...DEFAULTS,headerTargetBest:best},headerHud:{phase:'cross',mode,challenge:run,attempts:0,goals:0,result:null}});
  return {finish:()=>controller.headerFrame(0),storage};
}
afterEach(()=>useGame.getState().set({screen:'title',headerHud:null,settings:DEFAULTS}));
it('creates a real completed zero-hit baseline, not a partial result',()=>{
  const partial=setUp(null,0,3,'target','noContact');partial.finish();
  expect(useGame.getState().settings.headerTargetBest).toBeNull();expect(partial.storage.saveSettings).not.toHaveBeenCalled();
  const complete=setUp(null,0,4,'target','noContact');complete.finish();
  expect(useGame.getState().settings.headerTargetBest).toBe(0);
  expect(complete.storage.saveSettings).toHaveBeenCalledExactlyOnceWith({...DEFAULTS,headerTargetBest:0});
  complete.finish();expect(complete.storage.saveSettings).toHaveBeenCalledTimes(1);
});
it('improves a completed best only for higher actual target hits',()=>{
  const up=setUp(2,2,4,'target','goal');up.finish();expect(useGame.getState().settings.headerTargetBest).toBe(3);
  expect(up.storage.saveSettings).toHaveBeenCalledExactlyOnceWith({...DEFAULTS,headerTargetBest:3});
  for(const count of [2,3]){const worse=setUp(3,count,4,'target','noContact');worse.finish();expect(useGame.getState().settings.headerTargetBest).toBe(3);expect(worse.storage.saveSettings).not.toHaveBeenCalled();}
});
it('leaves the best untouched in free practice even with a suspended target run',()=>{
  const free=setUp(1,4,4,'free','goal');free.finish();
  expect(useGame.getState().settings.headerTargetBest).toBe(1);
  expect(useGame.getState().headerHud?.goals).toBe(1);expect(free.storage.saveSettings).not.toHaveBeenCalled();
});
