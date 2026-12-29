import {Quaternion,Vector3} from 'three';
import {predictCrossing,solveLaunch,type Wobble} from './ball';
import {BALL_R,DT,SPOT_Z} from './constants';
import {clamp,lerp} from './mathx';
import {FREE_KICK_ARM_BEFORE,freeKickTimingError,freeKickTimingGrade,type FreeKickTimingGrade} from './freeKickTiming';
import {KeeperMotion,HANDS_Z} from './motion/keeperMotion';
import {ShooterMotion} from './motion/shooterMotion';
import {copyPose,createPose} from './pose';
import type {Outcome,Technique,Vec2} from './types';
import {PkWorld,type WallObstacle} from './world';

export const FREE_KICK_Z=20;
export const FREE_KICK_WALL:readonly WallObstacle[]=[-1.16,-.58,0].map(x=>({x,z:FREE_KICK_Z-9.15,radius:.27,height:1.8}));
export type FreeKickPosition='left'|'center'|'right';
export interface FreeKickSetup {spot:{x:number;y:number;z:number};distance:number;wall:readonly WallObstacle[];yaw:number}
const flank=(side:-1|1):FreeKickSetup=>{
  const distance=24,x=side*6,z=Math.sqrt(distance*distance-x*x),yaw=Math.atan2(x,z),cs=Math.cos(yaw),sn=Math.sin(yaw);
  // The closest mannequin is exactly 9.15 m along the line to goal; the
  // others sit beside it toward the near post, never closer to the ball.
  const offsets=side===-1?[-1.16,-.58,0]:[0,.58,1.16];
  const wall=offsets.map(lateral=>({x:x-9.15*sn+lateral*cs,z:z-9.15*cs-lateral*sn,radius:.27,height:1.8}));
  return {distance,spot:{x,y:BALL_R,z},yaw,wall};
};
export const FREE_KICK_POSITIONS:Readonly<Record<FreeKickPosition,FreeKickSetup>>={
  center:{spot:{x:0,y:BALL_R,z:FREE_KICK_Z},distance:20,wall:FREE_KICK_WALL,yaw:0},
  left:flank(-1),right:flank(1),
};
export interface FreeKickSelection {lane:-1|0|1;height:'low'|'high';power:number;curve:-1|0|1|'knuckle'}
export interface FreeKickResult {outcome:Outcome;wall:boolean;timingMs:number|null;timingGrade:FreeKickTimingGrade;speed:number}
export const FREE_KICK_DEFAULT:FreeKickSelection={lane:1,height:'high',power:.55,curve:0};
/** Nominal goal-plane aim, not a predicted trajectory or promised goal. */
export const freeKickAimTarget=(s:Pick<FreeKickSelection,'lane'|'height'>):Vec2=>({x:s.lane*3.05,y:s.height==='high'?2.05:.55});
const valid=(s:FreeKickSelection)=>[-1,0,1].includes(s.lane)&&['low','high'].includes(s.height)&&Number.isFinite(s.power)&&s.power>=0&&s.power<=1&&([-1,0,1,'knuckle'] as const).includes(s.curve);
const techniqueOf=(s:FreeKickSelection):Technique=>s.curve==='knuckle'?'knuckle':s.curve===0?'instep':s.curve===-1?'curl':'outside';

/** Solve the intended unobstructed arc. The actual wall, keeper, post and
 * whole-ball crossing are left to Rapier. No goal is granted by aim alone. */
export function freeKickLaunch(s:FreeKickSelection,releaseAt:number|null,setup:FreeKickSetup=FREE_KICK_POSITIONS.center){
  const target=freeKickAimTarget(s),power=clamp(s.power,0,1);
  const error=freeKickTimingError(releaseAt);
  target.y+=Math.min(3.8,6.2*error);
  // An unattended run-up shanks the ball toward the open side. A high
  // mishit can otherwise deflect off a wall and score at particular low
  // powers. Choose a real wide trajectory, never override the verdict.
  if(releaseAt===null){target.x=setup.spot.x<=0?16:-16;target.y=4.5;}
  const speed=lerp(19,30,power)*(1-Math.min(.12,error*.14));
  const knuckle=s.curve==='knuckle';
  const spin={x:0,y:s.curve==='knuckle'?0:-s.curve*32,z:0};
  // Commit the air perturbation at launch; the keeper sees only observed
  // flight. The same input/spot gives the same shot, and a missed input
  // remains an ordinary wide mishit rather than a successful special kick.
  const side=setup.spot.x===0?(s.lane<0?-1:1):Math.sign(setup.spot.x);
  const wobble:Wobble|null=knuckle&&releaseAt!==null?{ax:side*16,ay:7,freq:2,phase:.25}:null;
  const velocity=solveLaunch(setup.spot,target,speed,spin,wobble);
  return {target,spin,velocity,wobble};
}

/** Isolated set-piece session. Only fixed-step physics decides the result;
 * its state is never sent to PK match, account, rewards or replay systems. */
export class FreeKickDrill {
  readonly world:PkWorld;
  phase:'ready'|'runup'|'flight'|'result'='ready';
  shooter=new ShooterMotion({foot:'right',duration:1.65,angle:.32,stutters:[],bounce:.8,tell:1,tellLead:.44,deception:{fakeX:0,gaze:0,shoulders:0}},'instep');
  keeper=new KeeperMotion();
  readonly shooterPose=createPose();
  selection:FreeKickSelection={...FREE_KICK_DEFAULT};
  result:FreeKickResult|null=null;
  private releaseAt:number|null=null;
  private kickSpeed=0;
  private tail=0;
  private read=false;
  readonly setup:FreeKickSetup;
  private readonly rotation:Quaternion;
  private readonly hips=new Quaternion();
  constructor(readonly position:FreeKickPosition='center'){
    this.setup=FREE_KICK_POSITIONS[position];
    this.rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),this.setup.yaw);
    this.world=new PkWorld(this.setup.wall);this.reset();
  }
  get ball(){return this.world.ball;}
  get time(){return this.shooter.t;}
  get released(){return this.releaseAt!==null;}
  get tailActive(){return this.phase==='result'&&this.tail<.65;}
  get armed(){return this.phase==='runup'&&!this.released&&this.time>=-FREE_KICK_ARM_BEFORE;}
  reset(){
    this.phase='ready';this.result=null;this.releaseAt=null;this.kickSpeed=0;this.tail=0;this.read=false;
    this.shooter=new ShooterMotion(this.shooter.plan,'instep');this.keeper=new KeeperMotion();
    this.world.reset();this.world.placeBall(this.setup.spot,[0,0,0,1]);this.world.setKeeper(this.keeper.pose,true);this.poseShooter();
  }
  start(selection:FreeKickSelection):boolean{
    if(this.phase!=='ready'||!valid(selection))return false;
    this.selection={...selection};this.phase='runup';return true;
  }
  release():boolean{
    if(!this.armed||this.time>=0)return false;
    this.releaseAt=this.time;return true;
  }
  private poseShooter(){
    copyPose(this.shooter.pose,this.shooterPose);
    const {spot,yaw}=this.setup,r=this.shooterPose.root,x=r[0],z=r[2]-SPOT_Z,cs=Math.cos(yaw),sn=Math.sin(yaw);
    r[0]=spot.x+x*cs+z*sn;r[2]=spot.z-x*sn+z*cs;
    // Only the root has a world orientation: child rotations stay local.
    if(yaw!==0)this.hips.fromArray(this.shooterPose.rot.hips).premultiply(this.rotation).toArray(this.shooterPose.rot.hips);
  }
  step(){
    if(this.phase==='ready'||this.phase==='result'&&!this.tailActive)return;
    const aim=freeKickAimTarget(this.selection);aim.x*=Math.cos(this.setup.yaw);
    this.shooter.step(DT,{aim,power:this.selection.power,technique:techniqueOf(this.selection)});this.poseShooter();
    // At 250 ms of observed flight, predict the crossing using an imperfect
    // spin estimate. No selected aim, RNG outcomes, or later aim changes.
    if(this.phase==='flight'&&!this.read&&this.time>=.25){
      this.read=true;const b=this.ball;
      const at=predictCrossing(b.pos,b.vel,{...b.spin,y:b.spin.y*.65},HANDS_Z,true);
      if(at)this.keeper.commit(at,{load:.16,tell:1,arrive:this.time+at.t,maxLoad:.36});
    }
    this.keeper.step(DT,this.time,this.phase==='flight'||this.phase==='result'?this.ball:null);
    this.world.setKeeper(this.keeper.pose);
    if(this.phase==='runup'&&this.time>=-1e-6){
      const launch=freeKickLaunch(this.selection,this.releaseAt,this.setup);
      this.kickSpeed=Math.hypot(launch.velocity.x,launch.velocity.y,launch.velocity.z);
      this.world.kick(launch.velocity,launch.spin,{wobble:launch.wobble});this.phase='flight';
    }
    this.world.step();if(this.world.held)this.keeper.holding=true;
    if(this.phase==='flight'&&this.world.outcome){
      this.result={outcome:this.world.outcome,wall:this.world.touchedWall,timingMs:this.releaseAt===null?null:Math.round(-this.releaseAt*1000),timingGrade:freeKickTimingGrade(this.releaseAt),speed:Math.round(this.kickSpeed*3.6)};
      this.phase='result';this.shooter.setMood(this.result.outcome==='goal'?'celebrate':'dejected');this.keeper.mood=this.result.outcome==='goal'?'dejected':'celebrate';
    }else if(this.phase==='result')this.tail+=DT;
  }
  dispose(){this.world.dispose();}
}
