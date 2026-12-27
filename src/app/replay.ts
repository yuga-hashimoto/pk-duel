import {PLANT_T} from '../core/constants';
import {Quaternion} from 'three';
import { copyPose, createPose } from '../core/pose';
import type { KickSim, SimEvent } from '../core/session';
import type { BallState, Pose, Vec3 } from '../core/types';

export interface Frame { t: number; shooter: Pose; keeper: Pose; ball: BallState; hip: number; plant: number; shift: number; load: boolean; sound: SimEvent['type'] | 'post' | 'glove' | null }
// 60 Hz plus event frames: retain the longest run-ups (~2.6 s) through
// the controller's 4.2 s post-contact tape, with headroom for impacts.
const CAP = 512;
const ballState = (): BallState => ({ pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, quat: [0, 0, 0, 1] });
export function copyBall(a: BallState, b: BallState): void { Object.assign(b.pos, a.pos); Object.assign(b.vel, a.vel); Object.assign(b.spin,a.spin); for (let i = 0; i < 4; i++) b.quat[i] = a.quat[i]!; }

/** The recorded run-up and finish of a kick, stored without allocating during play. */
export class ReplayBuffer {
  private readonly frames: Frame[] = Array.from({ length: CAP }, () => ({ t: 0, shooter: createPose(), keeper: createPose(), ball: ballState(), hip:0,plant:0,shift:0,load:false,sound: null }));
  private n = 0; private head = 0;
  clear(): void { this.n = this.head = 0; }
  record(s: KickSim): void {
    // During the ready pose simulation time does not advance. Replace the
    // same timestamp with the latest pose rather than spending tape capacity
    // on hundreds of identical cursor positions while the player waits.
    const last=this.n?this.get(this.n-1):null,same=last?.t===s.t;
    const f=same?last!:this.frames[this.head]!;
    f.t = s.t; copyPose(s.shooterPose, f.shooter); copyPose(s.keeperPose, f.keeper); copyBall(s.o.world.ball, f.ball);
    if(!same)f.sound = null;
    f.hip=s.shooter.cues.hipYaw; f.plant=s.shooter.cues.plantFootYaw; f.shift=s.keeper.cues.weightShift; f.load=s.keeper.cues.pushLegLoad>.15 && s.keeper.phase==='load';
    for (const e of s.events) { if (e.type === 'kick') f.sound = 'kick'; if (e.type === 'hit' && (e.hit.kind === 'post' || e.hit.kind === 'glove')) f.sound = e.hit.kind; }
    if(!same){this.head = (this.head + 1) % CAP; this.n = Math.min(CAP, this.n + 1);}
  }
  private get(i: number): Frame { return this.frames[(this.head - this.n + i + CAP) % CAP]!; }
  get plantTime():number { return Math.max(this.start,Math.min(this.end,PLANT_T)); }
  get start(): number { return this.n ? this.get(0).t : 0; }
  get end(): number { return this.n ? this.get(this.n - 1).t : 0; }
  /** Frames around time t with the blend factor between them. */
  at(t: number): { a: Frame; b: Frame; k: number } | null {
    if (this.n < 2) return null;
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.get(m).t <= t) lo = m; else hi = m; }
    const a = this.get(lo), b = this.get(hi);
    return { a, b, k: b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1 };
  }
  soundBetween(from: number, to: number): Frame['sound'] { for (let i = 0; i < this.n; i++) { const f = this.get(i); if (f.sound && f.t > from && f.t <= to) return f.sound; } return null; }
}
/** Only the recorded post-contact ball path is used to rebuild visual net
 * springs after a seek. 60 Hz sampling, bounded by the tape; no physics replay
 * or extrapolation outside the recorded interval. */
export function replayNetPath(buffer:Pick<ReplayBuffer,'start'|'end'|'at'>,cursor:number):{dt:number;position:Vec3}[]{
  if(!Number.isFinite(cursor))return [];
  const start=Math.max(0,buffer.start),end=Math.min(cursor,buffer.end),path:{dt:number;position:Vec3}[]=[];
  for(let at=start;at<end;){
    const next=Math.min(end,at+1/60),dt=next-at,frame=buffer.at(next);
    if(!frame||dt<=0)break;
    path.push({dt,position:lerpVec(frame.a.ball.pos,frame.b.ball.pos,frame.k,{x:0,y:0,z:0})});at=next;
  }
  return path;
}
export const lerpVec = (a: Vec3, b: Vec3, k: number, o: Vec3): Vec3 => { o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k; return o; };
const qa=new Quaternion(),qb=new Quaternion();
/** Blend the recorded ball state at the playback cursor. No simulation or
 * additional allocation, and quaternion slerp follows the shortest arc. */
export function interpolateReplayBall(a:BallState,b:BallState,k:number,out:BallState):void {
  lerpVec(a.pos,b.pos,k,out.pos);lerpVec(a.vel,b.vel,k,out.vel);lerpVec(a.spin,b.spin,k,out.spin);
  qa.fromArray(a.quat).slerp(qb.fromArray(b.quat),k);
  out.quat[0]=qa.x;out.quat[1]=qa.y;out.quat[2]=qa.z;out.quat[3]=qa.w;
}




export type PracticeReplayRate=.25|.5|1;
export const nextPracticeReplayRate=(rate:PracticeReplayRate):PracticeReplayRate=>rate===.25?.5:rate===.5?1:.25;
/** Step only the recorded playback cursor; the original simulation is never advanced. */
export function advancePracticeReplay(cursor:number,real:number,rate:PracticeReplayRate,paused:boolean,end:number,loopStart?:number):number {
  if(paused)return cursor;
  const next=cursor+real*rate;
  if(loopStart!==undefined&&Number.isFinite(loopStart)&&loopStart<0&&end>=0&&cursor>=loopStart&&cursor<=0&&next>=0)return loopStart+next%(-loopStart);
  return Math.min(end,next);
}

/** A clean replay is genuinely clean, including the 3D cue markers.
 * Revealing controls restores the player's explicit marker choice. */
export const replayShowsMarks=(hud:{reviewHidden?:boolean;reviewMarks?:boolean}):boolean=>!hud.reviewHidden&&hud.reviewMarks!==false;
