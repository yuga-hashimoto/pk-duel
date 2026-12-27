// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {Mesh,PerspectiveCamera} from 'three';
import {GoalNet} from './goalNet';
import {Trail} from './ballMesh';
import type {BallState,Vec3} from '../core/types';
import {replayNetPath,type ReplayBuffer} from '../app/replay';

const makeNet=()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({strokeRect:vi.fn()} as unknown as CanvasRenderingContext2D);
  return new GoalNet(.3);
};
const geometry=(net:GoalNet)=>((net.group.children[0] as Mesh).geometry.getAttribute('position').array as Float32Array);
const nearKnot=(net:GoalNet):Vec3=>{
  const p=geometry(net),i=3*30;return {x:p[i]!,y:p[i+1]!,z:p[i+2]!+.05};
};
const ball=(p:Vec3):BallState=>({pos:{...p},vel:{x:0,y:0,z:-20},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});
afterEach(()=>vi.restoreAllMocks());

it('does not move the net while inspecting the same paused frame even if the ball touches a knot',()=>{
  const net=makeNet(),at=nearKnot(net);
  net.update(1/60,at);
  const snapshot=Array.from(geometry(net));
  for(let i=0;i<8;i++)net.update(0,at);
  expect(Array.from(geometry(net))).toEqual(snapshot);
});

it('redrawing a paused trail does not append a new position or change its geometry at the same camera',()=>{
  const trail=new Trail(),cam=new PerspectiveCamera();cam.position.set(3,4,6);
  for(let i=0;i<6;i++)trail.update(ball({x:0,y:1,z:5-i*.25}),cam,1/60);
  const snapshot=Array.from(trail.mesh.geometry.getAttribute('position').array);
  for(let i=0;i<5;i++)trail.update(ball({x:0,y:1,z:3.75}),cam,0);
  expect(Array.from(trail.mesh.geometry.getAttribute('position').array)).toEqual(snapshot);
});

it('reconstructs the visual net identically from the recorded positions, independent of earlier playback or seeking',()=>{
  const net=makeNet(),rest=Array.from(geometry(net)),at=nearKnot(net);
  const samples=Array.from({length:8},(_,i)=>({dt:1/60,position:{...at,z:at.z+i*.005}}));
  net.restoreReplayPath(samples);
  const first=Array.from(geometry(net));expect(first).not.toEqual(rest);
  net.update(1/30,{...at,x:at.x+.2});
  net.restoreReplayPath(samples);expect(Array.from(geometry(net))).toEqual(first);
  net.restoreReplayPath([]);expect(Array.from(geometry(net))).toEqual(rest);
});

it('samples only real recorded positions from contact through the chosen cursor, not extrapolated time',()=>{
  const fake={start:-1,end:.12,at:(t:number)=>({a:{ball:ball({x:0,y:1,z:-t})},b:{ball:ball({x:0,y:1,z:-t})},k:0})} as unknown as ReplayBuffer;
  expect(replayNetPath(fake,-.3)).toEqual([]);
  const path=replayNetPath(fake,.07);
  expect(path.length).toBeGreaterThan(0);
  expect(path.reduce((n,s)=>n+s.dt,0)).toBeCloseTo(.07,8);
  expect(path.at(-1)?.position.z).toBeCloseTo(-.07,8);
  expect(replayNetPath(fake,1).at(-1)?.position.z).toBeCloseTo(-.12,8);
});
