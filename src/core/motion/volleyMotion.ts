import {Quaternion,Vector3} from 'three';
import {lerp,smooth} from '../mathx';
import {createPose,Fk,mirrorPose,PoseBuilder} from '../pose';
import type {Pose,Vec3} from '../types';

export const VOLLEY_CONTACT_AGE=.32;
const Y=new Vector3(0,1,0),X=new Vector3(1,0,0),Z=new Vector3(0,0,1);
/** Top of the rendered instep at z=.075m (boot mesh top .09m, ankle .08m). */
export function volleySurface(pose:Pose,side:-1|1,fk=new Fk()):{point:Vec3;normal:Vector3}{
  fk.update(pose);const bone=side===1?'footR':'footL';
  const v=fk.point(bone,side===1?.003:-.003,.01,.075,new Vector3());
  return {point:{x:v.x,y:v.y,z:v.z},normal:new Vector3(0,1,0).applyQuaternion(fk.rot[bone])};
}

/** A side-specific, planted-leg volley. The full swing is fixed by the
 * committed input clock, never by the moving ball or goalkeeper. */
export class VolleyMotion{
  readonly pose=createPose();
  private readonly right=createPose();private readonly b=new PoseBuilder();private readonly q=new Quaternion();
  constructor(public side:-1|1=1){}
  update(age:number|null,aim:-1|0|1=0):Pose{
    const t=age??0,b=this.b,load=smooth(0,.13,t),swing=smooth(.13,VOLLEY_CONTACT_AGE,t),follow=smooth(VOLLEY_CONTACT_AGE,.49,t),recover=smooth(.49,.85,t);
    const lean=load*(1-recover),strike=swing*(1-recover);
    const hipsYaw=Math.PI-.12*lean+.08*aim*strike*this.side;
    b.hipsPos.set(-.07-.07*lean,.865-.05*load+.055*swing-.005*recover,8.04-.10*swing+.10*recover);
    b.hipsRot.setFromAxisAngle(Y,hipsYaw).multiply(this.q.setFromAxisAngle(Z,.12*lean));
    b.chestRot.setFromAxisAngle(Y,hipsYaw+.15*lean).multiply(this.q.setFromAxisAngle(X,-.12*strike));
    b.headRot.setFromAxisAngle(Y,Math.PI-.15*(1-recover));
    // Support ankle remains under the body throughout the kicking swing.
    b.foot.L.set(-.25,.08,8.02);b.footRot.L.setFromAxisAngle(Y,Math.PI-.08);
    b.kneePole.L.set(0,.1,-1);
    // Wind up behind the body; whip the raised instep forward and lower it
    // to its initial grounded position after the follow-through.
    const footX=lerp(lerp(.22,.36,load),.30,swing)+.04*follow;
    const footY=lerp(lerp(.08,.32,load),.60,swing)+.025*follow;
    const footZ=lerp(lerp(8.16,8.44,load),7.30,swing)-.10*follow;
    b.foot.R.set(lerp(footX,.22,recover),lerp(footY,.08,recover),lerp(footZ,8.16,recover));
    b.footRot.R.setFromAxisAngle(Y,Math.PI+.15*lean).multiply(this.q.setFromAxisAngle(X,lerp(.35*load,-.12,swing)*(1-recover)));
    b.kneePole.R.set(.18*lean,.25*strike,-1);
    for(const s of ['L','R'] as const){
      const sign=s==='R'?1:-1;
      b.hand[s].set(b.hipsPos.x+sign*lerp(.33,.50,lean),b.hipsPos.y+.22+.13*lean,b.hipsPos.z+.06-sign*.16*strike);
      b.elbowPole[s].set(sign,-1,1);
    }
    b.build(this.side===1?this.pose:this.right);
    if(this.side===-1)mirrorPose(this.right,this.pose);
    return this.pose;
  }
}
