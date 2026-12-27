import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {readSide,readDrillVerdict} from './readDrill';
import {idleInput} from './session';
import {makeSim,play} from './testkit';
import {initPhysics,PkWorld} from './world';
import type {KickResult,Vec2} from './types';

const attempt=(target:Vec2,keeperTarget:Vec2|null,outcome:KickResult['outcome']='goal')=>({target,keeperTarget,outcome,crossing:{x:-target.x,y:target.y}});
describe('goalkeeper direction prediction',()=>{
  it('uses the keeper camera rather than world-side labels',()=>{
    expect([readSide(2.5),readSide(.4),readSide(-2.5)]).toEqual([-1,0,1]);
  });
  it('rewards the correct intended direction before contact even when execution drifts or a goal is conceded',()=>{
    expect(readDrillVerdict(attempt({x:2.5,y:.9},{x:1.8,y:1.8},'goal'),true)).toEqual({side:-1,verdict:'correct'});
    expect(readDrillVerdict(attempt({x:-.4,y:.9},{x:0,y:.3},'miss'),true)).toEqual({side:0,verdict:'correct'});
    expect(readDrillVerdict(attempt({x:-2.5,y:.9},{x:2.5,y:2},'saved'),true)).toEqual({side:1,verdict:'wrong'});
  });
  it('rejects a correct direction after ball contact or with no actual commitment',()=>{
    const r=attempt({x:-2.5,y:.9},{x:-2,y:1});
    expect(readDrillVerdict(r,false)).toEqual({side:1,verdict:'late'});
    expect(readDrillVerdict(r,null)).toEqual({side:1,verdict:'noCommit'});
    expect(readDrillVerdict({...r,keeperTarget:null},null)).toEqual({side:1,verdict:'noCommit'});
  });
});

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld()});
afterAll(()=>world.dispose());
describe('actual simulation commitment phase',()=>{
  it('records a dive accepted in the run-up as before contact',()=>{
    const sim=makeSim(world,'pro',7,'keeper');
    const r=play(sim,s=>({...idleInput(),dive:s.phase==='runup'&&s.t>=-.2&&!s.keeper.dive?{x:2.5,y:1}:null}));
    expect(r.keeperTarget).not.toBeNull();expect(sim.keeperBeforeContact).toBe(true);
  });
  it('records a dive accepted during ball flight as after contact and leaves no-input attempts unset',()=>{
    const sim=makeSim(world,'pro',8,'keeper');
    const r=play(sim,s=>({...idleInput(),dive:s.phase==='flight'&&!s.keeper.dive?{x:2.5,y:1}:null}));
    expect(r.keeperTarget).not.toBeNull();expect(sim.keeperBeforeContact).toBe(false);
    const none=makeSim(world,'pro',9,'keeper');play(none,idleInput);
    expect(none.keeperBeforeContact).toBeNull();
  });
});
