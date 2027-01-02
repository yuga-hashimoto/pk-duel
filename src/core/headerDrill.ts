import {Quaternion,Vector3} from 'three';
import {solveLaunch} from './ball';
import {BALL_R,DT,GRAVITY} from './constants';
import {CORNER_KICK_AT,cornerSpot,type CornerSwing} from './cornerTaker';
import {clamp,lerp,smooth} from './mathx';
import {KeeperMotion} from './motion/keeperMotion';
import {VolleyMotion,VOLLEY_CONTACT_AGE,volleySurface} from './motion/volleyMotion';
import {createPose,copyPose,Fk,PoseBuilder} from './pose';
import type {Pose,Vec3} from './types';
import type {PkWorld} from './world';

export type HeaderAim=-1|0|1;
/** The guarded mode selects a visible, committed lane before serving, never from the player's aim. */
/** With `corner` the ball is taken from the corner arc: `arrival` is then the flight time after the strike. */
export interface HeaderServe{side:-1|1;arrival:number;guard?:HeaderAim;corner?:{swing:CornerSwing}}
/** m/s² of sideways bend: an inswinger turns towards the goal line, an outswinger away from it. */
const CORNER_BEND={in:-4,out:2.4} as const;
export type HeaderResult='goal'|'saved'|'miss'|'noContact';
export interface HeaderGuardedReview{keeper:HeaderAim;aim:HeaderAim|null}
export type HeaderTimingHint='earlier'|'later'|'noInput';
export type CrossTechnique='header'|'volley';
export interface HeaderContact{pose:Pose;ball:Vec3;forehead:Vec3;time:number;boot?:Vec3}
export const HEADER_DIVE_CONTACT=.42;
/** A fixed teaching pace allows a readable 130ms real-time contact window. */
export const HEADER_PRACTICE_PACE=.75;
export type HeaderPace=typeof HEADER_PRACTICE_PACE|1;
export type HeaderMode='free'|'target'|'guardedSet'|'volley'|'volleySet';
export const isVolleyMode=(mode:HeaderMode):boolean=>mode==='volley'||mode==='volleySet';
export const isGuardedSet=(mode:HeaderMode):boolean=>mode==='guardedSet'||mode==='volleySet';
export const headerPaceFor=(mode:HeaderMode,freePace:HeaderPace):HeaderPace=>mode==='target'?HEADER_PRACTICE_PACE:mode==='free'?freePace:1;
/** Radius of the small frontal surface patch on the existing humanoid head. */
export const HEADER_CONTACT_REACH=.045;
const Y=new Vector3(0,1,0),X=new Vector3(1,0,0),ZERO={x:0,y:0,z:0};
const plain=(v:Vector3):Vec3=>({x:v.x,y:v.y,z:v.z});
const fk=new Fk(),v=new Vector3();
/** Joint offset from the same 1.83m rig used to render the player. */
export const headerForehead=(pose:Pose):Vec3=>plain(fk.update(pose).point('head',0,.175,.083,v));
const headNormal=(pose:Pose):Vector3=>new Vector3(0,0,1).applyQuaternion(fk.update(pose).rot.head);

/** Whole-body dive with crouch, push-off, forward flight and braced landing. IK
 * uses the normal fixed-length limbs, never a ball-position-driven body snap. */
export class HeaderMotion{
  readonly pose=createPose();
  private readonly b=new PoseBuilder();private readonly yaw=new Quaternion();private readonly q=new Quaternion();
  private local(x:number,y:number,z:number,out:Vector3){return out.set(x,y,z).applyQuaternion(this.yaw).add(this.b.hipsPos);}
  update(age:number|null,aim:HeaderAim=0):Pose{
    const t=age??0,b=this.b,load=smooth(0,.15,t),push=smooth(.15,.42,t),land=smooth(.48,.93,t);
    const dive=Math.max(0,push),pitch=lerp(lerp(.03,.32,load),1.30,dive),lower=lerp(lerp(.94,.70,load),1.05,push);
    b.hipsPos.set(0,lerp(lower,.24,land),8-1.25*push-.55*land);
    this.yaw.setFromAxisAngle(Y,Math.PI);b.hipsRot.copy(this.yaw).multiply(this.q.setFromAxisAngle(X,lerp(pitch,1.43,land)));
    b.chestRot.copy(this.yaw).multiply(this.q.setFromAxisAngle(X,lerp(pitch,1.47,land)));
    // Neck extends during flight rather than pointing the face at the ground.
    b.headRot.setFromAxisAngle(Y,Math.PI-.15*aim*push).multiply(this.q.setFromAxisAngle(X,lerp(.05,.38,push)+.18*land));
    for(const side of ['L','R'] as const){
      const sign=side==='L'?1:-1;
      // Feet remain on grass while loading; follow the body backward after push-off.
      this.local(sign*.14,lerp(.08-b.hipsPos.y,-.25,push),lerp(.06+(8-b.hipsPos.z),-.73,push),b.foot[side]);
      b.foot[side].y=lerp(Math.max(.08,b.foot[side].y),.10,land);
      b.footRot[side].copy(this.yaw).multiply(this.q.setFromAxisAngle(X,-.55*push));
      b.kneePole[side].set(0,1,1).applyQuaternion(this.yaw);
      this.local(sign*lerp(.31,.46,push),lerp(.18,.20,push),lerp(.18,.13,push),b.hand[side]);
      b.hand[side].y=lerp(b.hand[side].y,.12,land);
      b.hand[side].z-=land*.45;
      b.elbowPole[side].set(sign,-1,-1).applyQuaternion(this.yaw);
    }
    return b.build(this.pose);
  }
}

/** Offline arcade-only session. Not a PK technique, practice-record key or duel.
 * Incoming cross follows a gravity arc; a real spatial forehead or instep overlap is
 * required to transfer it to the existing Rapier ball/goal simulation. */
export class HeaderDrill{
  time=0;inputAt:number|null=null;contact:HeaderContact|null=null;result:HeaderResult|null=null;
  active=false;aim:HeaderAim=0;private resultAt:number|null=null;
  /** The keeper command and player's accepted input become reviewable only
   * after the physical verdict. A default centre aim is not an input. */
  get guardedReview():HeaderGuardedReview|null{
    if(!this.result||this.feed.guard===undefined)return null;
    return {keeper:this.feed.guard,aim:this.inputAt===null?null:this.aim};
  }
  /** Post-verdict guidance towards a tested contact timing, never a hit
   * guarantee or a live cue. Contact and scoring remain spatial/physical. */
  get timingHint():HeaderTimingHint|null{
    if(this.result!=='noContact')return null;
    if(this.inputAt===null)return 'noInput';
    const reference=this.arrivalAt-(this.technique==='volley'?VOLLEY_CONTACT_AGE+.03:HEADER_DIVE_CONTACT+.05);
    const difference=this.inputAt-reference;
    return difference>DT?'earlier':difference<-DT?'later':null;
  }
  /** Actual accepted input relative to first physical strike contact, in
   * simulation milliseconds. Only a finished attempt may reveal this value. */
  get contactLeadMs():number|null{
    if(!this.result||!this.contact||this.inputAt===null)return null;
    const lead=this.contact.time-this.inputAt;
    return Number.isFinite(lead)&&lead>=0?Math.round(lead*1000):null;
  }
  /** Drill time at which the ball is struck (a corner has a run-up first). */
  get kickAt():number{return this.feed.corner?CORNER_KICK_AT:0;}
  /** Drill time at which the feed reaches the contact zone. */
  get arrivalAt():number{return this.feed.corner?CORNER_KICK_AT+clamp(this.feed.arrival,1.8,2.3):clamp(this.feed.arrival,1.15,1.7);}
  get struck():boolean{return this.time>=this.kickAt-1e-6;}
  get serveFeed():Readonly<HeaderServe>{return this.feed;}
  /** Fixed spot the feed is aimed at, and the velocity it leaves with. */
  get target():Readonly<Vec3>{return this.to;}
  get launchVelocity():Readonly<Vec3>{return this.launch;}
  get tailActive():boolean{return !!this.contact&&this.resultAt!==null&&this.time-this.resultAt<.65;}
  readonly motion:HeaderMotion|VolleyMotion;
  readonly incoming={pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},spin:{x:0,y:3,z:0},quat:[0,0,0,1] as [number,number,number,number]};
  readonly offPitch=createPose();
  private from:Vec3={...ZERO};private launch:Vec3={...ZERO};private to:Vec3={...ZERO};private bend=0;
  private keeper:KeeperMotion|null=null;
  constructor(private readonly world:PkWorld,private feed:HeaderServe,readonly technique:CrossTechnique='header'){this.motion=technique==='volley'?new VolleyMotion(feed.side):new HeaderMotion();this.offPitch.root=[50,.95,25];this.prepare();this.resetKeeper();}
  get ball(){return this.contact?this.world.ball:this.incoming;}
  get pose(){return this.motion.pose;}
  get keeperPose(){return this.keeper?.pose??this.offPitch;}
  get guarded(){return !!this.keeper;}
  private resetKeeper():void{
    const guard=this.feed.guard;
    this.keeper=guard===undefined?null:new KeeperMotion({offset:guard*.7});
    if(this.keeper){this.keeper.step(0,0,null);this.world.setKeeper(this.keeper.pose,true);}
  }
  /** A lane is chosen before the cross. Its visible offset and dive never read
   * the player's hidden direction, and only actual capsules can stop the ball. */
  private stepKeeper():void{
    const k=this.keeper,guard=this.feed.guard;if(!k||guard===undefined)return;
    const arrival=this.arrivalAt;
    if(!k.dive&&this.time>=arrival-.15)k.commit({x:2.35*guard,y:1.02},{load:.10,tell:1,arrive:arrival+.49,maxLoad:.2});
    k.holding=this.world.held;k.step(DT,this.time,null);this.world.setKeeper(k.pose,!this.contact);
  }
  private prepare():void{
    const corner=this.feed.corner,arrival=this.arrivalAt-this.kickAt;
    if(this.motion instanceof VolleyMotion)this.motion.side=this.feed.side;
    const ideal=this.motion.update(this.technique==='volley'?VOLLEY_CONTACT_AGE:HEADER_DIVE_CONTACT);
    const surface=this.technique==='volley'?volleySurface(ideal,this.feed.side,fk):{point:headerForehead(ideal),normal:headNormal(ideal)};
    const head=surface.point,normal=surface.normal;
    // Cross approaches the selected contact surface without tracking the live pose.
    const target={x:head.x+normal.x*.12,y:head.y+normal.y*.12,z:head.z+normal.z*.12};
    this.from=corner?cornerSpot(this.feed.side):{x:this.feed.side*4.3,y:this.technique==='volley'?.5:1.0,z:target.z-.27};
    this.bend=corner?CORNER_BEND[corner.swing]:0;this.to=target;
    this.launch={x:(target.x-this.from.x)/arrival,y:(target.y-this.from.y+.5*GRAVITY*arrival*arrival)/arrival,z:(target.z-this.from.z-.5*this.bend*arrival*arrival)/arrival};
    this.motion.update(null);this.cross(0);
  }
  serve(feed:HeaderServe=this.feed):void{
    this.feed=feed;this.time=0;this.inputAt=null;this.contact=null;this.result=null;this.resultAt=null;this.aim=0;this.active=true;this.world.reset();this.prepare();this.resetKeeper();
  }
  interrupt():void{
    this.serve();this.active=false;
  }
  dive(aim:HeaderAim):boolean{if(!this.active||this.result||this.inputAt!==null||!this.struck||this.time>(this.feed.corner?this.arrivalAt:this.feed.arrival)+.2||![-1,0,1].includes(aim))return false;this.inputAt=this.time;this.aim=aim;return true;}
  private cross(elapsed:number):void{
    const t=Math.max(0,elapsed);
    const p=this.incoming.pos,vel=this.incoming.vel,f=this.from,u=this.launch;
    p.x=f.x+u.x*t;p.y=Math.max(BALL_R,f.y+u.y*t-.5*GRAVITY*t*t);p.z=f.z+u.z*t+.5*this.bend*t*t;
    Object.assign(vel,{x:u.x,y:u.y-GRAVITY*t,z:u.z+this.bend*t});
    // A ball still on its corner spot has not moved yet.
    if(t<=0&&this.feed.corner)Object.assign(vel,ZERO);
    const q=new Quaternion().setFromAxisAngle(Y,t*3);q.toArray(this.incoming.quat);
  }
  step():void{
    if(!this.active||(this.result&&!this.tailActive))return;
    this.time+=DT;const age=this.inputAt===null?null:this.time-this.inputAt;
    this.motion.update(age,this.aim);this.stepKeeper();
    if(this.contact){this.world.step();if(this.result===null){if(this.world.outcome)this.result=this.world.outcome==='goal'?'goal':this.world.outcome==='saved'?'saved':'miss';else if(this.time>(this.guarded?this.contact.time+3.7:4))this.result='miss';if(this.result)this.resultAt=this.time;}return;}
    this.cross(this.time-this.kickAt);
    if(age!==null&&age>=(this.technique==='volley'?.17:.21)&&age<=(this.technique==='volley'?.49:.51)){
      const forehead=headerForehead(this.pose),surface=this.technique==='volley'?volleySurface(this.pose,this.feed.side,fk):{point:forehead,normal:headNormal(this.pose)};
      const point=surface.point,p=this.incoming.pos,n=surface.normal,dx=p.x-point.x,dy=p.y-point.y,dz=p.z-point.z;
      if(Math.hypot(dx,dy,dz)<=BALL_R+HEADER_CONTACT_REACH&&dx*n.x+dy*n.y+dz*n.z>=-.015){
        this.contact={pose:copyPose(this.pose,createPose()),ball:{...p},forehead,time:this.time,...(this.technique==='volley'?{boot:point}:{})};
        // The ball continues from the actual collision point. No repositioning
        // to a predetermined spot or result based solely on input direction.
        this.world.placeBall(p,this.incoming.quat);
        const spin={x:0,y:2,z:0};
        this.world.kick(solveLaunch(p,{x:2.35*this.aim,y:1.02},this.technique==='volley'?17:14,spin),spin);return;
      }
    }
    if(this.time>=(this.feed.corner?this.arrivalAt+.6:Math.min(2.4,Math.max(1.15,this.feed.arrival)+.6))&&(age===null||age>=.93))this.result='noContact';
  }
}
