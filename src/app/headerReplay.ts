import {DT} from '../core/constants';
import {copyPose,createPose,lerpPose} from '../core/pose';
import type {BallState,Pose} from '../core/types';
import {copyBall,interpolateReplayBall} from './replay';

export const HEADER_REPLAY_RATE=.5;
// Empty goal adjudicates within four seconds; guarded shots run until the
// physics verdict (up to 5.4 s). Retain the whole 60 Hz recording in both.
const CAP=256,GUARDED_CAP=360,INTERVAL=2*DT;
interface HeaderFrame {t:number;pose:Pose;ball:BallState;contact:boolean;keeper?:Pose}
const ballState=():BallState=>({pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});

/** The actual last cross, not a new physics simulation or another score.
 * Ordinary frames sample at 60 Hz; the exact accepted input, physical contact and verdict
 * frames are retained even when they fall between samples. */
export class HeaderReplayBuffer{
  // Allocate at header-practice entry, not during a timing-critical dive.
  private readonly frames:HeaderFrame[];
  constructor(private readonly guarded=false,cap=guarded?GUARDED_CAP:CAP){this.frames=Array.from({length:cap},()=>({t:0,pose:createPose(),ball:ballState(),contact:false,...(guarded?{keeper:createPose()}:{})}));}
  private n=0;private head=0;private contactAt:number|null=null;private inputAt:number|null=null;
  private get(i:number):HeaderFrame{return this.frames[(this.head-this.n+i+this.frames.length)%this.frames.length]!;}
  clear():void{this.n=this.head=0;this.contactAt=null;this.inputAt=null;}
  get ready():boolean{return this.n>=2&&this.end>this.start;}
  get start():number{return this.n?this.get(0).t:0;}
  get end():number{return this.n?this.get(this.n-1).t:0;}
  get contactTime():number|null{return this.contactAt!==null&&this.contactAt>=this.start&&this.contactAt<=this.end?this.contactAt:null;}
  get inputTime():number|null{return this.inputAt!==null&&this.inputAt>=this.start&&this.inputAt<=this.end?this.inputAt:null;}
  /** Snapshots the first accepted dive at the actual simulation time. */
  markInput(t:number,pose:Pose,ball:BallState,keeper?:Pose):void{
    if((this.guarded&&!keeper)||this.inputAt!==null||!Number.isFinite(t)||t<0||(this.n&&t<this.end))return;
    this.record(t,pose,ball,false,true,keeper);this.inputAt=t;
  }
  record(t:number,pose:Pose,ball:BallState,contact:boolean,force=false,keeper?:Pose):void{
    if((this.guarded&&!keeper)||!Number.isFinite(t)||t<0)return;
    const last=this.n?this.get(this.n-1):null,same=last?.t===t;
    if(last&&t<last.t)return;
    if(last&&!same&&!force&&t-last.t+1e-8<INTERVAL)return;
    if(contact&&last&&!last.contact&&this.contactAt===null)this.contactAt=t;
    const f=same?last!:this.frames[this.head]!;
    f.t=t;f.contact=contact;copyPose(pose,f.pose);copyBall(ball,f.ball);if(keeper&&f.keeper)copyPose(keeper,f.keeper);
    if(!same){this.head=(this.head+1)%this.frames.length;this.n=Math.min(this.frames.length,this.n+1);}
  }
  sample(t:number,out:Pose,ball:BallState,keeper?:Pose):{contact:boolean}|null{
    if(!this.ready||!Number.isFinite(t))return null;
    let lo=0,hi=this.n-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(this.get(mid).t<=t)lo=mid;else hi=mid;}
    const a=this.get(lo),b=this.get(hi),k=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t)));
    lerpPose(a.pose,b.pose,k,out);interpolateReplayBall(a.ball,b.ball,k,ball);if(keeper&&a.keeper&&b.keeper)lerpPose(a.keeper,b.keeper,k,keeper);
    return {contact:a.contact||(k>=1&&b.contact)};
  }
}
