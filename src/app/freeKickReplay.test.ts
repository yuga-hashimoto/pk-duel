import {afterAll,beforeAll,expect,it} from 'vitest';
import {FreeKickDrill,FREE_KICK_DEFAULT} from '../core/freeKickDrill';
import {initPhysics} from '../core/world';
import {createPose} from '../core/pose';
import {FreeKickReplay} from './freeKickReplay';
import type {BallState} from '../core/types';

let d:FreeKickDrill;
beforeAll(async()=>{await initPhysics();d=new FreeKickDrill();});
afterAll(()=>d.dispose());
const output=():BallState=>({pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});
// Quaternion interpolation normalizes components at the endpoints; compare
// every sampled coordinate to floating-point precision.
function approximately(x:unknown):unknown{
  if(typeof x==='number')return expect.closeTo(x,10);
  if(Array.isArray(x))return x.map(approximately);
  if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,approximately(v)]));
  return x;
}
function play(tape:FreeKickReplay,release:boolean,low=false){
  d.reset();d.start({...FREE_KICK_DEFAULT,lane:-1,height:low?'low':'high',power:.25,curve:-1});tape.begin(d);
  let input:number|null=null,contact:number|null=null,verdict:number|null=null,wall:number|null=null;
  let wallBall:BallState|null=null;
  for(let i=0;i<800&&d.phase!=='result';i++){
    if(release&&d.phase==='runup'&&d.time>=-.12&&!d.released&&d.release()){
      tape.markRelease(d);input=tape.time(d);
    }
    const was=d.phase;d.step();tape.record(d,was==='runup'&&d.phase==='flight'||d.result!==null);
    if(was==='runup'&&d.phase==='flight')contact=tape.time(d);
    if(d.world.touchedWall&&wall===null){wall=tape.time(d);wallBall=structuredClone(d.ball);}
    if(d.result)verdict=tape.time(d);
  }
  return {input,contact,verdict,wall,wallBall};
}
it('records the actual input, kick, and physical verdict, not another simulated kick',()=>{
  const tape=new FreeKickReplay(),s=createPose(),k=createPose(),b=output();
  const at=play(tape,true);
  expect(d.result?.outcome).toBe('goal');expect(tape.ready).toBe(true);
  expect(tape.start).toBe(0);expect(tape.inputTime).toBe(at.input);
  expect(tape.contactTime).toBe(at.contact);expect(tape.end).toBe(at.verdict);expect(tape.keyMoment).toEqual({kind:'verdict',at:at.verdict});
  const before=structuredClone({ball:d.ball,pose:d.shooterPose,keeper:d.keeper.pose,result:d.result,time:d.time});
  tape.sample(tape.start,s,b,k);expect(b.pos.z).toBe(20);
  tape.sample(tape.end,s,b,k);expect(b).toEqual(before.ball);expect(k).toEqual(approximately(before.keeper));expect(s).toEqual(approximately(before.pose));
  tape.sample(tape.inputTime!,s,b,k);expect(b.pos.z).toBe(20);
  expect({ball:d.ball,pose:d.shooterPose,keeper:d.keeper.pose,result:d.result,time:d.time}).toEqual(before);
});
it('a miss or wall collision is reviewable but never invents an accepted release',()=>{
  const tape=new FreeKickReplay(),s=createPose(),k=createPose(),b=output();
  play(tape,false);expect(d.result?.outcome).not.toBe('goal');expect(tape.ready).toBe(true);expect(tape.inputTime).toBeNull();
  const at=play(tape,true,true);expect(d.result?.wall).toBe(true);expect(tape.inputTime).not.toBeNull();
  expect(at.wall).not.toBeNull();expect(tape.keyMoment).toEqual({kind:'wall',at:at.wall});
  tape.sample(at.wall!,s,b,k);expect(b).toEqual(at.wallBall);
  tape.sample(tape.end,s,b,k);expect(b).toEqual(d.ball);
  tape.clear();expect(tape.ready).toBe(false);expect(tape.inputTime).toBeNull();expect(tape.keyMoment).toBeNull();expect(tape.sample(0,s,b,k)).toBeNull();
});
