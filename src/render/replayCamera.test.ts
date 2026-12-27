import {PerspectiveCamera,Vector3} from 'three';
import {describe,expect,it} from 'vitest';
import {ShooterMotion} from '../core/motion/shooterMotion';
import {Fk} from '../core/pose';
import {nextReplayAngle,replayShot} from './cameras';

describe('wide tactical practice replay',()=>{
  it('includes the whole goal, penalty spot, approach and goalkeeper across landscape and portrait layouts',()=>{
    const points=[[-3.72,0,0],[3.72,0,0],[-3.72,2.5,0],[3.72,2.5,0],[0,.11,11],[-3,0,17],[3,1.9,17],[-3,1.9,17],[3,0,17],[-4,2.7,5],[4,0,5]];
    for(const aspect of [16/9,4/3,19.5/9,9/19.5,320/568])for(const foot of ['right','left'] as const){
      const shot=replayShot('wide',{x:0,y:.11,z:11},{x:0,y:.7,z:.2},foot,aspect);
      const camera=new PerspectiveCamera(shot.fov,aspect,.1,200);camera.position.set(shot.pos.x,shot.pos.y,shot.pos.z);camera.lookAt(shot.look.x,shot.look.y,shot.look.z);camera.updateMatrixWorld(true);
      expect(shot.fov).toBeLessThan(115);
      for(const p of points){const projected=new Vector3(p[0]!,p[1]!,p[2]!).project(camera);expect(Math.abs(projected.x),`${aspect} ${foot} ${p}`).toBeLessThan(.96);expect(Math.abs(projected.y),`${aspect} ${foot} ${p}`).toBeLessThan(.96);expect(Math.abs(projected.z)).toBeLessThan(1);}
    }
  });
  it('frames the actual skeletal approach for a long run-up on both kicking feet',()=>{
    for(const aspect of [16/9,9/19.5])for(const foot of ['right','left'] as const)for(const angle of [.4,.75]){
      const m=new ShooterMotion({foot,duration:2.5,angle,stutters:[],bounce:.5,tell:1,tellLead:.55,deception:{fakeX:0,gaze:0,shoulders:0}}),fk=new Fk();
      const shot=replayShot('wide',{x:0,y:.11,z:11},{x:0,y:.7,z:.2},foot,aspect);
      const camera=new PerspectiveCamera(shot.fov,aspect,.1,260);camera.position.set(shot.pos.x,shot.pos.y,shot.pos.z);camera.lookAt(shot.look.x,shot.look.y,shot.look.z);camera.updateMatrixWorld(true);
      for(let n=0;n<360&&m.t<0;n++){
        m.step(1/120,{aim:{x:2,y:1},power:.8,technique:'inside'});if(n%8!==0)continue;
        fk.update(m.pose);
        for(const bone of ['head','hips','footL','footR','handL','handR'] as const){const v=fk.pos[bone].clone().project(camera);expect(Math.abs(v.x),`${foot} ${angle} ${m.t} ${bone}`).toBeLessThan(.98);expect(Math.abs(v.y)).toBeLessThan(.98);}
      }
    }
  });
  it('cycles the original three replay angles and the new wide one in a predictable order',()=>{
    expect(nextReplayAngle('strike')).toBe('front');expect(nextReplayAngle('front')).toBe('net');expect(nextReplayAngle('net')).toBe('wide');expect(nextReplayAngle('wide')).toBe('strike');
  });
});
