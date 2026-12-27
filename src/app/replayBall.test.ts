import {expect,it} from 'vitest';
import type {BallState} from '../core/types';
import {copyBall,interpolateReplayBall} from './replay';
const ball=(p:Partial<BallState>={}):BallState=>({pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},spin:{x:0,y:0,z:0},quat:[0,0,0,1],...p});
it('snapshots actual angular velocity without sharing a mutable simulation object',()=>{
  const source=ball({spin:{x:9,y:-7,z:3}}),target=ball();
  copyBall(source,target);
  source.spin.x=0;
  expect(target.spin).toEqual({x:9,y:-7,z:3});
});
it('interpolates ball position and rotation smoothly between recorded frames without applying extra physics',()=>{
  const a=ball({pos:{x:2,y:1,z:3},spin:{x:8,y:0,z:0}}),b=ball({pos:{x:4,y:3,z:1},vel:{x:2,y:4,z:6},spin:{x:4,y:2,z:0},quat:[0,Math.SQRT1_2,0,Math.SQRT1_2]});
  const saved=JSON.stringify([a,b]),out=ball();
  interpolateReplayBall(a,b,.5,out);
  expect(out.pos).toEqual({x:3,y:2,z:2});expect(out.vel).toEqual({x:1,y:2,z:3});expect(out.spin).toEqual({x:6,y:1,z:0});
  expect(out.quat[1]).toBeCloseTo(Math.sin(Math.PI/8));expect(out.quat[3]).toBeCloseTo(Math.cos(Math.PI/8));
  expect(Math.hypot(...out.quat)).toBeCloseTo(1);expect(JSON.stringify([a,b])).toBe(saved);
  interpolateReplayBall(a,b,0,out);expect(out).toEqual(a);
  interpolateReplayBall(a,b,1,out);expect(out.quat[1]).toBeCloseTo(b.quat[1]);
  const opposite=ball({quat:[0,-Math.SQRT1_2,0,-Math.SQRT1_2]});
  interpolateReplayBall(a,opposite,.5,out);expect(out.quat[1]).toBeCloseTo(Math.sin(Math.PI/8));expect(out.quat[3]).toBeCloseTo(Math.cos(Math.PI/8));
});
