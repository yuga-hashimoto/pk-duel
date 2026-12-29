import {afterAll,beforeAll,expect,it} from 'vitest';
import {BALL_R,SPOT_Z} from './constants';
import {FreeKickDrill,FREE_KICK_POSITIONS,freeKickLaunch,type FreeKickPosition,type FreeKickSelection} from './freeKickDrill';
import {predictCrossing} from './ball';
import {initPhysics} from './world';
import {Fk} from './pose';

beforeAll(initPhysics);const drills:FreeKickDrill[]=[];afterAll(()=>drills.forEach(d=>d.dispose()));
const make=(position:FreeKickPosition)=>{const d=new FreeKickDrill(position);drills.push(d);return d;};
const choice:FreeKickSelection={lane:1,height:'high',power:.7,curve:0};
it('offers real centre and mirrored flank spots with legal wall distance',()=>{
  const c=FREE_KICK_POSITIONS.center,l=FREE_KICK_POSITIONS.left,r=FREE_KICK_POSITIONS.right;
  expect(c.spot).toEqual({x:0,y:BALL_R,z:20});expect(c.distance).toBe(20);
  expect(l.distance).toBe(24);expect(r.distance).toBe(24);
  expect(l.spot.x).toBeLessThan(-4);expect(r.spot.x).toBe(-l.spot.x);expect(r.spot.z).toBe(l.spot.z);
  for(const setup of [c,l,r]){
    expect(Math.hypot(setup.spot.x,setup.spot.z)).toBeCloseTo(setup.distance,6);
    expect(setup.wall).toHaveLength(3);
    for(const o of setup.wall)expect(Math.hypot(o.x-setup.spot.x,o.z-setup.spot.z)).toBeGreaterThanOrEqual(9.15-1e-8);
    expect(Math.min(...setup.wall.map(o=>Math.hypot(o.x-setup.spot.x,o.z-setup.spot.z)))).toBeCloseTo(9.15,6);
  }
  expect(l.wall.map(o=>[-o.x,o.z])).toEqual(r.wall.map(o=>[o.x,o.z]).reverse().map(([x,z])=>[expect.closeTo(x!,8),expect.closeTo(z!,8)]));
});
it('positions the ball and rotates the solved body around the real spot, not merely the camera',()=>{
  const c=make('center'),l=make('left'),r=make('right');
  for(const d of [c,l,r]){expect(d.ball.pos).toEqual(d.setup.spot);d.start(choice);}
  // Compare all world joints with the actual local solved pose transformed
  // rigidly around the new spot at a deterministic run-up sample.
  for(let i=0;i<35;i++)for(const d of [c,l,r])d.step();
  const k=new Fk().update(c.shooterPose);
  for(const d of [l,r]){
    const f=new Fk().update(d.shooterPose),dx=d.setup.spot.x,dz=d.setup.spot.z;
    const local=new Fk().update(d.shooter.pose),yaw=Math.atan2(dx,dz),cs=Math.cos(yaw),sn=Math.sin(yaw);
    for(const name of ['hips','head','footL','footR','toeL','toeR'] as const){
      const p=local.pos[name],a=f.pos[name];const px=p.x,pz=p.z-SPOT_Z;
      expect(a.x).toBeCloseTo(dx+cs*px+sn*pz,6);
      expect(a.y).toBeCloseTo(p.y,6);expect(a.z).toBeCloseTo(dz-sn*px+cs*pz,6);
      expect(a.distanceTo(f.pos.hips)).toBeCloseTo(local.pos[name].distanceTo(local.pos.hips),6);
    }
    expect(f.pos.hips.distanceTo(k.pos.hips)).toBeGreaterThan(4);
  }
});
it('launch solves from each actual flank spot toward the visible target',()=>{
  for(const position of ['left','center','right'] as const){
    const setup=FREE_KICK_POSITIONS[position],launch=freeKickLaunch(choice,-.12,setup);
    const cross=predictCrossing(setup.spot,launch.velocity,launch.spin,0,false)!;
    expect(cross.x).toBeCloseTo(launch.target.x,1);expect(cross.y).toBeCloseTo(launch.target.y,1);
  }
});
it('each new spot allows genuine goals and wall hits while unattended attempts cannot score',()=>{
  for(const position of ['left','right'] as const){
    const d=make(position);let goals=0,walls=0;
    for(const lane of [-1,0,1] as const)for(const height of ['low','high'] as const)for(const power of [.25,.7,1])for(const curve of [-1,0,1] as const){
      for(const release of [true,false]){
        d.reset();d.start({lane,height,power,curve});
        for(let step=0;step<800&&d.phase!=='result';step++){
          if(release&&d.phase==='runup'&&d.time>=-.12&&!d.released)d.release();
          d.step();
        }
        expect(d.result).not.toBeNull();expect(d.result?.outcome).toBe(d.world.outcome);
        if(release){goals+=Number(d.result?.outcome==='goal');walls+=Number(d.result?.wall);}
        else expect(d.result?.outcome,[position,lane,height,power,curve].join(' ')).not.toBe('goal');
      }
    }
    expect(goals).toBeGreaterThan(0);expect(walls).toBeGreaterThan(0);
  }
});
it.each((['center','left','right'] as const).flatMap(position=>([-1,0,1] as const).map(lane=>({position,lane}))))('no-input cannot score at $position for lane $lane over every power step',({position,lane})=>{
    const d=make(position);
    for(const height of ['low','high'] as const)for(let n=0;n<=20;n++)for(const curve of [-1,0,1,'knuckle'] as const){
      d.reset();d.start({lane,height,power:n/20,curve});
      for(let step=0;step<800&&d.phase!=='result';step++)d.step();
      expect(d.result?.outcome,[position,lane,height,n,curve].join(' ')).not.toBe('goal');
      expect(d.result).not.toBeNull();
    }
},30000);

it.each(['center','left','right'] as const)('knuckle shots produce physical goals and blocked attempts from %s',position=>{
  const d=make(position);let goals=0,walls=0;
  for(const lane of [-1,0,1] as const)for(const height of ['low','high'] as const)for(const power of [.35,.65,1]){
    d.reset();expect(d.start({lane,height,power,curve:'knuckle'})).toBe(true);
    for(let step=0;step<1000&&d.phase!=='result';step++){
      if(d.phase==='runup'&&d.time>=-.12&&!d.released)d.release();
      d.step();
    }
    expect(d.result).not.toBeNull();expect(d.result?.outcome).toBe(d.world.outcome);
    goals+=Number(d.result?.outcome==='goal');walls+=Number(d.result?.wall);
  }
  expect(goals).toBeGreaterThan(0);expect(walls).toBeGreaterThan(0);
});
