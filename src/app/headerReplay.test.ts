import {expect,it} from 'vitest';
import {HeaderReplayBuffer,HEADER_REPLAY_RATE} from './headerReplay';
import {createPose} from '../core/pose';
import type {BallState} from '../core/types';

const ball=():BallState=>({pos:{x:0,y:1,z:8},vel:{x:0,y:0,z:-10},spin:{x:0,y:1,z:0},quat:[0,0,0,1]});
it('copies recorded physical samples and interpolates only between them',()=>{
  const tape=new HeaderReplayBuffer(),p=createPose(),b=ball(),out=createPose(),bo=ball();
  expect(tape.ready).toBe(false);
  p.root=[0,1,8];tape.record(0,p,b,false,true);
  p.root=[2,1,6];b.pos.x=2;b.pos.z=6;tape.record(.04,p,b,true,true);
  p.root[0]=99;b.pos.x=99;
  expect(tape.ready).toBe(true);expect(tape.start).toBe(0);expect(tape.end).toBe(.04);
  expect(tape.sample(.02,out,bo)).toEqual({contact:false});
  expect(out.root[0]).toBeCloseTo(1);expect(bo.pos.x).toBeCloseTo(1);expect(bo.pos.z).toBeCloseTo(7);
  expect(tape.sample(.1,out,bo)).toEqual({contact:true});expect(out.root[0]).toBe(2);expect(bo.pos.x).toBe(2);
  expect(tape.sample(-1,out,bo)).toEqual({contact:false});expect(bo.pos.x).toBe(0);
  expect(HEADER_REPLAY_RATE).toBe(.5);
});
it('keeps exact contact and finish frames while sampling ordinary frames at 60Hz and clears between crosses',()=>{
  const tape=new HeaderReplayBuffer(),p=createPose(),b=ball(),out=createPose(),bo=ball();
  tape.record(0,p,b,false,true);
  b.pos.x=1;tape.record(1/120,p,b,false);expect(tape.ready).toBe(false);
  b.pos.x=2;tape.record(2/120,p,b,false);expect(tape.ready).toBe(true);
  b.pos.x=3;tape.record(3/120,p,b,true,true);
  expect(tape.sample(3/120,out,bo)).toEqual({contact:true});expect(bo.pos.x).toBe(3);
  b.pos.x=4;tape.record(4/120,p,b,true,true);expect(tape.end).toBe(4/120);
  tape.clear();expect(tape.ready).toBe(false);expect(tape.sample(0,out,bo)).toBeNull();
});

it('bounds unusually long recordings and starts at the oldest retained physical frame',()=>{
  const tape=new HeaderReplayBuffer(),p=createPose(),b=ball(),out=createPose(),bo=ball();
  for(let i=0;i<400;i++){b.pos.x=i;tape.record(i/60,p,b,true,true);}
  expect(tape.start).toBeCloseTo(144/60);
  expect(tape.end).toBeCloseTo(399/60);
  tape.sample(0,out,bo);expect(bo.pos.x).toBe(144);
});

it('exposes only a retained exact contact transition, never a miss or clipped contact',()=>{
  const tape=new HeaderReplayBuffer(),p=createPose(),b=ball();
  tape.record(0,p,b,false,true);tape.record(.1,p,b,false,true);
  expect(tape.contactTime).toBeNull();
  tape.record(.108333,p,b,true,true);tape.record(.2,p,b,true,true);
  expect(tape.contactTime).toBe(.108333);
  for(let i=20;i<400;i++)tape.record(i/60,p,b,true,true);
  expect(tape.contactTime).toBeNull();
  tape.clear();expect(tape.contactTime).toBeNull();
});

it('retains the exact first accepted input sample, including time zero, and clears it between crosses',()=>{
  const tape=new HeaderReplayBuffer(),p=createPose(),b=ball(),out=createPose(),bo=ball();
  tape.record(0,p,b,false,true);expect(tape.inputTime).toBeNull();
  b.pos.x=1;tape.markInput(1/120,p,b);
  b.pos.x=20;tape.markInput(2/120,p,b); // a later input cannot replace it
  tape.record(3/120,p,b,false,true);
  expect(tape.inputTime).toBe(1/120);
  tape.sample(tape.inputTime!,out,bo);expect(bo.pos.x).toBe(1);
  for(let i=20;i<400;i++)tape.record(i/60,p,b,false,true);
  expect(tape.inputTime).toBeNull();
  tape.clear();expect(tape.inputTime).toBeNull();
  b.pos.x=0;tape.record(0,p,b,false,true);tape.markInput(0,p,b);
  b.pos.x=3;tape.record(1/60,p,b,false,true);
  expect(tape.inputTime).toBe(0);
  tape.sample(0,out,bo);expect(bo.pos.x).toBe(0);
});

it('copies and interpolates the actual keeper pose for guarded cross replays',()=>{
  const tape=new HeaderReplayBuffer(true),p=createPose(),k=createPose(),out=createPose(),outK=createPose(),b=ball();
  k.root=[0,.8,.2];tape.record(0,p,b,false,true,k);
  k.root=[2,.8,.2];tape.record(.04,p,b,true,true,k);k.root[0]=99;
  expect(tape.sample(.02,out,b,outK)).toEqual({contact:false});expect(outK.root[0]).toBeCloseTo(1);
  tape.sample(.04,out,b,outK);expect(outK.root[0]).toBe(2);
});

it('guarded replays preserve the keeper at exact accepted input and retain the full 5.3 s of physics',()=>{
  const tape=new HeaderReplayBuffer(true),p=createPose(),k=createPose(),out=createPose(),outK=createPose(),b=ball();
  k.root=[-.7,.8,.2];tape.record(0,p,b,false,true,k);
  k.root[0]=-.5;tape.markInput(1/120,p,b,k);
  k.root[0]=99;
  tape.sample(1/120,out,b,outK);expect(outK.root[0]).toBe(-.5);
  for(let i=1;i<=318;i++){k.root[0]=i/100;tape.record(i/60,p,b,i>100,false,k);}
  expect(tape.start).toBe(0);expect(tape.inputTime).toBe(1/120);expect(tape.contactTime).not.toBeNull();
  tape.sample(tape.inputTime!,out,b,outK);expect(outK.root[0]).toBe(-.5);
});
