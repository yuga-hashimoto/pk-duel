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
    headerDrill:{result,tailActive:false,contact:result==='goal',timingHint:result==='noContact'?'later':null,contactLeadMs:result==='goal'?450:null},headerAcc:0,
    world:{crossing:{x:2.35*(run.lanes[run.attempts]??0),y:1}},
    view:{aspect:1.6,pose:vi.fn(),frame:vi.fn(),cheer:vi.fn()},audio:{play:vi.fn(),volumes:vi.fn()},hub:{},storage,
  }) as {headerFrame(real:number):void};
  useGame.getState().set({screen:'headerPractice',graphicsLost:false,settings:{...DEFAULTS,headerTargetBest:best},headerHud:{pace:.75,freePace:.75,phase:'cross',mode,challenge:run,attempts:0,goals:0,fastAttempts:0,fastGoals:0,result:null,timingHint:null,contactLeadMs:null,goalLane:null,replaying:false,replayPaused:false}});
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

it('shows post-miss timing guidance only in free practice and never updates scores for the hint',()=>{
  const free=setUp(null,0,0,'free','noContact');free.finish();
  expect(useGame.getState().headerHud).toMatchObject({phase:'result',attempts:1,goals:0,timingHint:'later'});
  expect(free.storage.saveSettings).not.toHaveBeenCalled();
  const target=setUp(null,0,0,'target','noContact');target.finish();
  expect(useGame.getState().headerHud).toMatchObject({phase:'result',attempts:0,goals:0,timingHint:null});
  expect(useGame.getState().headerHud?.challenge?.attempts).toBe(1);
  expect(target.storage.saveSettings).not.toHaveBeenCalled();
});

it('captures only the completed measurement and actual goal crossing for the result UI',()=>{
  const free=setUp(null,0,0,'free','goal');free.finish();
  expect(useGame.getState().headerHud).toMatchObject({phase:'result',goals:1,contactLeadMs:450,goalLane:expect.any(Number)});
  const miss=setUp(null,0,0,'free','noContact');miss.finish();
  expect(useGame.getState().headerHud).toMatchObject({phase:'result',contactLeadMs:null,goalLane:null});
  expect(free.storage.saveSettings).not.toHaveBeenCalled();expect(miss.storage.saveSettings).not.toHaveBeenCalled();
});

it('keeps real-time and teaching-pace free header scores separate and never credits target attempts to either',()=>{
  const slow=setUp(null,0,0,'free','goal');
  const g=useGame.getState(),initial={...g.headerHud!,attempts:2,goals:1,fastAttempts:1,fastGoals:0};
  g.set({headerHud:initial});slow.finish();
  expect(useGame.getState().headerHud).toMatchObject({attempts:3,goals:2,fastAttempts:1,fastGoals:0});
  const fast=setUp(null,0,0,'free','goal');
  useGame.getState().set({headerHud:{...initial,pace:1,freePace:1}});
  fast.finish();
  expect(useGame.getState().headerHud).toMatchObject({attempts:2,goals:1,fastAttempts:2,fastGoals:1});
  fast.finish();expect(useGame.getState().headerHud).toMatchObject({fastAttempts:2,fastGoals:1});
  const target=setUp(null,0,0,'target','goal');
  useGame.getState().set({headerHud:{...initial,mode:'target',freePace:1}});
  target.finish();
  expect(useGame.getState().headerHud).toMatchObject({attempts:2,goals:1,fastAttempts:1,fastGoals:0});
  expect(useGame.getState().headerHud?.challenge?.attempts).toBe(1);
});
