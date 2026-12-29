import {Quaternion,Vector3} from 'three';
import {BALL_R,SPOT_Z} from '../constants';
import {smooth,track} from '../mathx';
import {createPose,lerpPose,PoseBuilder,scalePose} from '../pose';
import {BONES} from '../rig';
import type {Pose,ShooterCues} from '../types';

const UP=new Vector3(0,1,0),AXIS=new Vector3(1,0,0);
const FOREHEAD=new Vector3(0,.175,.083);
const offset=(name:string)=>new Vector3(...BONES.find(b=>b.name===name)!.offset);
const SPINE=offset('spine'),CHEST=offset('chest'),NECK=offset('neck'),HEAD=offset('head');
const FACE=Math.PI,CONTACT_PITCH=1.75,HEAD_PITCH=1.0;

/** Fictional arcade PK form: a low forward dive into the stationary penalty
 * ball. The final body is anchored by the rig's actual forehead tangent,
 * not a foot strike hidden by animation. No live ball position or result is
 * read, so all clients keep the existing deterministic strike clock. */
export class DivingPenaltyMotion{
  private readonly builder=new PoseBuilder();
  private readonly dive=createPose();
  private readonly q=new Quaternion();
  private readonly hip=new Quaternion();
  private readonly chest=new Quaternion();
  private readonly head=new Quaternion();
  private readonly mid=new Quaternion();
  private readonly normal=new Vector3();
  private readonly anchor=new Vector3();
  private readonly temp=new Vector3();
  private orient(out:Quaternion,yaw:number,pitch:number):void{
    out.setFromAxisAngle(UP,FACE-yaw).multiply(this.q.setFromAxisAngle(AXIS,pitch));
  }
  apply(pose:Pose,t:number,cues:ShooterCues,scale:number):void{
    const blend=smooth(-.65,-.35,t)*(1-smooth(.72,1.36,t));
    if(blend<=0)return;
    const b=this.builder;
    // These are the same smoothed, truthful aim cues used by ordinary kicks.
    // Compute the authored contact anchor in the unscaled rig. This matches
    // PoseBuilder's hip/spine/chest/neck/head forward-kinematics chain.
    const hipYaw=cues.hipYaw,chestYaw=cues.shoulderYaw+cues.hipYaw*.25,headYaw=cues.hipYaw*.75+cues.gazeYaw*.12;
    const headPitch=HEAD_PITCH+cues.trunkLean*.10;
    this.orient(this.hip,hipYaw,CONTACT_PITCH);
    this.orient(this.chest,chestYaw,CONTACT_PITCH);
    this.orient(this.head,headYaw,headPitch);
    this.normal.set(0,0,1).applyQuaternion(this.head);
    this.anchor.set(0,BALL_R/scale,SPOT_Z).addScaledVector(this.normal,-BALL_R/scale);
    this.anchor.sub(this.temp.copy(SPINE).applyQuaternion(this.hip));
    this.anchor.sub(this.temp.copy(CHEST).applyQuaternion(this.mid.copy(this.hip).slerp(this.chest,.5)));
    this.anchor.sub(this.temp.copy(NECK).applyQuaternion(this.chest));
    this.anchor.sub(this.temp.copy(HEAD).applyQuaternion(this.mid.copy(this.chest).slerp(this.head,.5)));
    this.anchor.sub(this.temp.copy(FOREHEAD).applyQuaternion(this.head));
    // A continuous authored push-off, flight, brace and recovery around that
    // fixed penalty spot, independent of whether the shot goes in.
    const pitch=track([[-.65,.25],[-.4,.65],[-.2,1.30],[0,CONTACT_PITCH],[.22,1.53],[.48,1.42],[.8,.85],[1.36,.12]],t);
    const hp=track([[-.65,.25],[-.4,.55],[-.2,.78],[0,headPitch],[.2,.8],[.48,.55],[.8,.26],[1.36,.1]],t);
    b.hipsPos.copy(this.anchor);
    b.hipsPos.y+=track([[-.65,.58],[-.42,.40],[-.2,.17],[0,0],[.18,.03],[.42,-.015],[.75,.17],[1.36,.62]],t);
    b.hipsPos.z+=track([[-.65,1.04],[-.40,.67],[-.2,.36],[0,0],[.18,-.36],[.42,-.65],[.75,-1.12],[1.36,-1.85]],t);
    this.orient(b.hipsRot,hipYaw,pitch);
    this.orient(b.chestRot,chestYaw,pitch);
    this.orient(b.headRot,headYaw,hp);
    const trail=track([[-.65,.06],[-.4,.30],[-.2,.61],[0,.73],[.22,.68],[.48,.52],[.72,.25],[1.36,.08]],t);
    const feetY=track([[-.65,.08],[-.4,.08],[-.2,.20],[0,.27],[.22,.17],[.48,.085],[.75,.08],[1.36,.08]],t);
    for(const s of ['L','R'] as const){
      const k=s==='L'?-1:1;
      b.foot[s].set(b.hipsPos.x+.16*k,feetY+(s==='R'?.035*Math.max(0,Math.sin(Math.PI*smooth(-.45,.45,t))):0),b.hipsPos.z+trail);
      this.orient(b.footRot[s],cues.plantFootYaw*(s==='L'?1:.7),track([[-.65,0],[-.4,.35],[-.12,-.25],[.22,-.16],[.48,0],[1.36,0]],t));
      // Lift the ankle just enough to keep the actual boot sole above grass
      // while it rolls forward into the push-off.
      b.foot[s].y=Math.max(b.foot[s].y,.025-this.temp.set(0,-.055,.14).applyQuaternion(b.footRot[s]).y);
      b.kneePole[s].set(0,.8,-.6);
      const arms=track([[-.65,-.13],[-.4,.12],[-.2,.35],[0,.43],[.22,.48],[.48,.41],[.75,.17],[1.36,-.05]],t);
      b.hand[s].set(b.hipsPos.x+k*.39,Math.max(.13,b.hipsPos.y+.02),b.hipsPos.z-arms);
      b.elbowPole[s].set(k,-.2,.65);
    }
    b.build(this.dive);scalePose(this.dive,scale,SPOT_Z);
    lerpPose(pose,this.dive,blend,pose);
  }
}
