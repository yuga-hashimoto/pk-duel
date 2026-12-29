import {DT} from '../core/constants';
import {copyPose,createPose,lerpPose} from '../core/pose';
import type {BallState,Pose} from '../core/types';
import {copyBall,interpolateReplayBall} from './replay';

export const HEADER_REPLAY_RATE=.5;
// Header contact/goal adjudication completes by four seconds. Keep 60 Hz
// snapshots plus exact input/contact/finish frames; hard-bound the local tape.
const CAP=256,INTERVAL=2*DT;
interface HeaderFrame {t:number;pose:Pose;ball:BallState;contact:boolean}
const ballState=():BallState=>({pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},spin:{x:0,y:0,z:0},quat:[0,0,0,1]});

/** The actual last cross, not a new physics simulation or another score.
 * Ordinary frames sample at 60 Hz; the exact accepted input, physical contact and verdict
 * frames are retained even when they fall between samples. */
export class HeaderReplayBuffer{
  // Allocate at header-practice entry, not during a timing-critical dive.
  private readonly frames:HeaderFrame[]=Array.from({length:CAP},()=>({t:0,pose:createPose(),ball:ballState(),contact:false}));
  private n=0;private head=0;private contactAt:number|null=null;private inputAt:number|null=null;
  private get(i:number):HeaderFrame{return this.frames[(this.head-this.n+i+CAP)%CAP]!;}
  clear():void{this.n=this.head=0;this.contactAt=null;this.inputAt=null;}
  get ready():boolean{return this.n>=2&&this.end>this.start;}
  get start():number{return this.n?this.get(0).t:0;}
  get end():number{return this.n?this.get(this.n-1).t:0;}
  get contactTime():number|null{return this.contactAt!==null&&this.contactAt>=this.start&&this.contactAt<=this.end?this.contactAt:null;}
  get inputTime():number|null{return this.inputAt!==null&&this.inputAt>=this.start&&this.inputAt<=this.end?this.inputAt:null;}
  /** Snapshots the first accepted dive at the actual simulation time. */
  markInput(t:number,pose:Pose,ball:BallState):void{
    if(this.inputAt!==null||!Number.isFinite(t)||t<0||(this.n&&t<this.end))return;
    this.record(t,pose,ball,false,true);this.inputAt=t;
  }
  record(t:number,pose:Pose,ball:BallState,contact:boolean,force=false):void{
    if(!Number.isFinite(t)||t<0)return;
    const last=this.n?this.get(this.n-1):null,same=last?.t===t;
    if(last&&t<last.t)return;
    if(last&&!same&&!force&&t-last.t+1e-8<INTERVAL)return;
    if(contact&&last&&!last.contact&&this.contactAt===null)this.contactAt=t;
    const f=same?last!:this.frames[this.head]!;
    f.t=t;f.contact=contact;copyPose(pose,f.pose);copyBall(ball,f.ball);
    if(!same){this.head=(this.head+1)%CAP;this.n=Math.min(CAP,this.n+1);}
  }
  sample(t:number,out:Pose,ball:BallState):{contact:boolean}|null{
    if(!this.ready||!Number.isFinite(t))return null;
    let lo=0,hi=this.n-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(this.get(mid).t<=t)lo=mid;else hi=mid;}
    const a=this.get(lo),b=this.get(hi),k=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t)));
    lerpPose(a.pose,b.pose,k,out);interpolateReplayBall(a.ball,b.ball,k,ball);
    return {contact:a.contact||(k>=1&&b.contact)};
  }
}
