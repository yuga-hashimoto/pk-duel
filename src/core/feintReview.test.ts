import {afterAll,beforeAll,expect,it} from 'vitest';
import {initPhysics,PkWorld} from './world';
import {makeSim,play} from './testkit';
import {idleInput} from './session';
import {feintReview} from './decisionReview';
import {KeeperMotion} from './motion/keeperMotion';
import type {KickResult} from './types';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());

it('acknowledges a real feint once and rejects a second input during the same animation',()=>{
  const motion=new KeeperMotion();
  expect(motion.feint('step',1,1)).toBe(true);
  expect(motion.feint('step',-1,1)).toBe(false);
});
it('records only accepted human keeper feints, and reports the final actual CPU decision separately from the outcome',()=>{
  const sim=makeSim(world,'pro',7,'keeper');let sent=0;
  const r=play(sim,s=>{
    const feint=s.phase==='runup'&&s.t>=-1&&sent<2?1:0;
    if(feint)sent++;
    return {...idleInput(),feint};
  });
  expect(sent).toBe(2);
  expect(r.keeperFeints).toMatchObject({count:1});
  const report=feintReview(r)!;
  expect(report.firstAt).toBe(r.keeperFeints!.firstAt);
  expect(report.firstAt).toBeLessThan(0);
  expect(report.strategy).toBe(r.decisions.find(d=>d.by==='shooter')!.strategy);
  const conceded:KickResult={...r,outcome:'goal'};expect(feintReview(conceded)).toEqual(report);
});
it('does not invent a feint for idle or older records, or a CPU reaction for absent logs',()=>{
  const idle=play(makeSim(world,'pro',8,'keeper'),idleInput);
  expect(idle.keeperFeints).toEqual({count:0,firstAt:null});
  expect(feintReview(idle)).toBeNull();
  expect(feintReview({...idle,keeperFeints:undefined})).toBeNull();
  expect(feintReview({...idle,keeperFeints:{count:1,firstAt:NaN}})).toBeNull();
  expect(feintReview({...idle,keeperFeints:{count:1,firstAt:-1},decisions:[]})).toEqual({count:1,firstAt:-1,strategy:null});
});
