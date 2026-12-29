import {afterAll,beforeAll,expect,it} from 'vitest';
import {BALL_R,SPOT_Z} from './constants';
import {FreeKickDrill,FREE_KICK_Z,FREE_KICK_WALL,freeKickLaunch,type FreeKickSelection} from './freeKickDrill';
import {PkWorld,initPhysics} from './world';
import {predictCrossing} from './ball';
let drill:FreeKickDrill;
beforeAll(async()=>{await initPhysics();drill=new FreeKickDrill();});afterAll(()=>drill.dispose());
const selection:FreeKickSelection={lane:1,height:'high',power:.7,curve:0};
const finish=()=>{for(let i=0;i<800&&drill.phase!=='result';i++)drill.step();};
const play=(s:FreeKickSelection,releaseAt:number|null=-.12)=>{
  drill.reset();expect(drill.start(s)).toBe(true);
  for(let i=0;i<800&&drill.phase!=='result';i++){
    if(releaseAt!==null&&drill.phase==='runup'&&drill.time>=releaseAt&&!drill.released)drill.release();
    drill.step();
  }
};
it('starts behind the penalty spot, with a regulation-distance solid training wall',()=>{
  expect(FREE_KICK_Z).toBeGreaterThan(SPOT_Z+5);
  expect(drill.ball.pos).toEqual({x:0,y:BALL_R,z:FREE_KICK_Z});
  expect(FREE_KICK_Z-FREE_KICK_WALL[0]!.z).toBeCloseTo(9.15);
});
it('aim, power and spin alter real flight and timing penalizes mishits',()=>{
  const a=freeKickLaunch(selection,-.12);
  const b=freeKickLaunch({...selection,lane:-1},-.12);
  const c=freeKickLaunch({...selection,power:.2,curve:1},-.12);
  const d=freeKickLaunch(selection,-1);
  expect(a.target.x).toBeGreaterThan(b.target.x);expect(c.spin.y).not.toBe(a.spin.y);
  expect(Math.hypot(...Object.values(c.velocity))).toBeLessThan(Math.hypot(...Object.values(a.velocity)));
  expect(d.target.y).toBeGreaterThan(a.target.y);
  const crossing=predictCrossing({x:0,y:BALL_R,z:FREE_KICK_Z},a.velocity,a.spin,0,false);
  expect(crossing?.x).toBeCloseTo(a.target.x,1);
});
it('requires one accepted release and ignores repeat actions and starts during play',()=>{
  drill.reset();expect(drill.release()).toBe(false);
  expect(drill.start(selection)).toBe(true);expect(drill.start(selection)).toBe(false);
  for(let i=0;i<400&&drill.time<-.15;i++)drill.step();
  expect(drill.release()).toBe(true);expect(drill.release()).toBe(false);
  finish();expect(drill.result).not.toBeNull();
  expect(drill.result?.outcome).toBe(drill.world.outcome);
  expect(drill.release()).toBe(false);
});
it('no-input never scores and the keeper does not read the selected aim before contact',()=>{
  drill.reset();drill.start(selection);
  for(let i=0;i<800&&drill.phase==='runup';i++){expect(drill.keeper.dive).toBeNull();drill.step();}
  finish();expect(drill.result?.outcome).not.toBe('goal');
  expect(drill.result?.timingMs).toBeNull();
});
it('different physical attempts include a wall collision and a genuine goal',()=>{
  let goal=false,wall=false,saved=false;
  for(const lane of [-1,0,1] as const)for(const height of ['low','high'] as const)for(const power of [.25,.7,1])for(const curve of [-1,0,1] as const){
    play({lane,height,power,curve});
    expect(drill.result?.outcome).toBe(drill.world.outcome);
    if(drill.result?.outcome==='goal'){goal=true;expect(drill.world.crossing).not.toBeNull();}
    wall ||= !!drill.result?.wall;
    saved ||= drill.result?.outcome==='saved';
  }
  expect(goal).toBe(true);expect(wall).toBe(true);expect(saved).toBe(true);
});
it('reset isolates abandoned attempts and an ordinary world has no wall',()=>{
  drill.reset();drill.start(selection);drill.step();drill.reset();
  expect(drill.phase).toBe('ready');expect(drill.result).toBeNull();expect(drill.ball.pos.z).toBe(FREE_KICK_Z);
  const pk=new PkWorld();expect(pk.ball.pos.z).toBe(SPOT_Z);expect(pk.touchedWall).toBe(false);pk.dispose();
});

it('the same aiming controls can clear a wall, hit the barrier or be saved, based on actual flight',()=>{
  const low:FreeKickSelection={lane:-1,height:'low',power:.25,curve:-1};
  play(low);expect(drill.result?.wall).toBe(true);
  play({...low,height:'high'});expect(drill.result?.outcome).toBe('goal');
  play({...low,curve:1});expect(drill.result?.outcome).toBe('saved');
});
it('a left bend curves left relative to the identical launch without spin, and vice versa',()=>{
  for(const curve of [-1,1] as const){
    const launch=freeKickLaunch({...selection,curve},-.12);
    const start={x:0,y:BALL_R,z:FREE_KICK_Z};
    const withSpin=predictCrossing(start,launch.velocity,launch.spin,FREE_KICK_Z-9.15,false)!;
    const withoutSpin=predictCrossing(start,launch.velocity,{x:0,y:0,z:0},FREE_KICK_Z-9.15,false)!;
    expect((withSpin.x-withoutSpin.x)*curve).toBeGreaterThan(.1);
  }
});
it('an unattended run cannot yield a goal for any offered target, power or bend',()=>{
  for(const lane of [-1,0,1] as const)for(const height of ['low','high'] as const)for(const power of [.25,.7,1])for(const curve of [-1,0,1] as const){
    play({lane,height,power,curve},null);
    expect(drill.result?.outcome,`${lane} ${height} ${power} ${curve}`).not.toBe('goal');
  }
});

it('reports the actual timing error separately from a physical goal or miss',()=>{
  play(selection,-.6);expect(drill.result?.timingGrade).toBe('penalty');
  play(selection,-.12);expect(drill.result?.timingGrade).toBe('within');
  play(selection,null);expect(drill.result?.timingGrade).toBe('none');
});

it('knuckle free kicks use a real deterministic zero-spin wobble rather than a cosmetic label',()=>{
  const selected:FreeKickSelection={lane:-1,height:'high',power:.65,curve:'knuckle'};
  const launch=freeKickLaunch(selected,-.12);
  expect(launch.spin).toEqual({x:0,y:0,z:0});expect(launch.wobble).not.toBeNull();
  expect(freeKickLaunch(selected,-.12)).toEqual(launch);
  const start={x:0,y:BALL_R,z:FREE_KICK_Z};
  const atWall=predictCrossing(start,launch.velocity,launch.spin,FREE_KICK_Z-9.15,false,launch.wobble)!;
  const still=predictCrossing(start,launch.velocity,launch.spin,FREE_KICK_Z-9.15,false,null)!;
  expect(Math.hypot(atWall.x-still.x,atWall.y-still.y)).toBeGreaterThan(.05);
  const crossing=predictCrossing(start,launch.velocity,launch.spin,0,false,launch.wobble)!;
  expect(crossing.x).toBeCloseTo(launch.target.x,1);expect(crossing.y).toBeCloseTo(launch.target.y,1);
  expect(freeKickLaunch(selected,null).wobble).toBeNull();
  drill.reset();expect(drill.start(selected)).toBe(true);
  for(let i=0;i<800&&drill.phase==='runup';i++){if(drill.time>=-.12&&!drill.released)drill.release();drill.step();}
  expect(drill.phase).toBe('flight');expect(drill.ball.spin).toEqual({x:0,y:0,z:0});finish();
  expect(drill.result).not.toBeNull();expect(drill.result?.outcome).toBe(drill.world.outcome);
});

it('uses the existing knuckle swing on the actual shooter rig',()=>{
  function pose(curve:FreeKickSelection['curve']){
    drill.reset();drill.start({...selection,curve});
    for(let i=0;i<400&&drill.time<.12;i++){
      if(drill.time>=-.12&&!drill.released)drill.release();drill.step();
    }
    return structuredClone(drill.shooterPose);
  }
  expect(pose('knuckle')).not.toEqual(pose(0));
});
