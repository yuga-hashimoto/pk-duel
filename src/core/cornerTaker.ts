import {Quaternion,Vector3} from 'three';
import {BALL_R,DT,SPOT_Z} from './constants';
import {ShooterMotion,type ShooterPlan} from './motion/shooterMotion';
import {copyPose,createPose} from './pose';
import type {Foot,Vec3} from './types';

export type CornerSwing='in'|'out';
export type CornerSide=-1|1;
/** The ball rests in the corner arc, on the goal line. */
export const cornerSpot=(side:CornerSide):Vec3=>({x:side*33.8,y:BALL_R,z:.16});
/** A right foot bends the ball to the left: from the right corner that is away from goal. */
export const cornerFoot=(side:CornerSide,swing:CornerSwing):Foot=>(side===1)===(swing==='out')?'right':'left';
const plan=(foot:Foot):ShooterPlan=>({foot,duration:1.25,angle:.2,stutters:[],bounce:.8,tell:1,tellLead:.4,deception:{fakeX:0,gaze:0,shoulders:0}});
/** Seconds of run-up before the ball leaves. */
export const CORNER_KICK_AT=-new ShooterMotion(plan('right'),'curl').start;
const Y=new Vector3(0,1,0);

/** The team mate taking the corner: the penalty run-up and swing, turned to face the box.
 * The pose depends only on the drill time, so a recording shows the same kick. */
export class CornerTaker{
  readonly pose=createPose();
  private motion:ShooterMotion;private at=0;private readonly hips=new Quaternion();private readonly turn=new Quaternion();
  private yaw:number;
  constructor(readonly side:CornerSide,readonly swing:CornerSwing,/** initial flight direction of the ball */ direction:{x:number;z:number}){
    this.motion=new ShooterMotion(plan(cornerFoot(side,swing)),'curl');
    this.yaw=Math.atan2(-direction.x,-direction.z);this.turn.setFromAxisAngle(Y,this.yaw);this.place();
  }
  poseAt(time:number){
    const t=Math.max(0,Math.min(time,CORNER_KICK_AT+1.4));
    if(t<this.at-1e-6){this.motion=new ShooterMotion(this.motion.plan,'curl');this.at=0;}
    while(this.at<t-1e-6){this.motion.step(DT,{aim:{x:0,y:1.6},power:.8,technique:'curl'});this.at+=DT;}
    this.place();return this.pose;
  }
  private place():void{
    copyPose(this.motion.pose,this.pose);
    const r=this.pose.root,x=r[0],z=r[2]-SPOT_Z,cs=Math.cos(this.yaw),sn=Math.sin(this.yaw),spot=cornerSpot(this.side);
    r[0]=spot.x+x*cs+z*sn;r[2]=spot.z-x*sn+z*cs;
    this.hips.fromArray(this.pose.rot.hips).premultiply(this.turn).toArray(this.pose.rot.hips);
  }
}
