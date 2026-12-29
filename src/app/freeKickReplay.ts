import {HeaderReplayBuffer} from './headerReplay';
import type {FreeKickDrill} from '../core/freeKickDrill';

/** A free kick uses the same bounded 60Hz two-rig recording as guarded
 * crosses. Its non-negative clock starts at the actual run-up start, not
 * the kick at t=0. The physical world is never stepped by reading this tape. */
export class FreeKickReplay{
  private readonly tape=new HeaderReplayBuffer(true);
  private from=0;
  private wallAt:number|null=null;
  private verdictAt:number|null=null;
  get ready(){return this.tape.ready;}
  get start(){return this.tape.start;}
  get end(){return this.tape.end;}
  get inputTime(){return this.tape.inputTime;}
  get contactTime(){return this.tape.contactTime;}
  /** The first physical wall contact is more useful than the verdict for
   * a blocked free kick. If that frame is no longer retained, use the verdict. */
  get keyMoment():{kind:'wall'|'verdict';at:number}|null{
    if(!this.ready||this.verdictAt===null)return null;
    if(this.wallAt!==null&&this.wallAt>=this.start&&this.wallAt<=this.end)return {kind:'wall',at:this.wallAt};
    return this.verdictAt>=this.start&&this.verdictAt<=this.end?{kind:'verdict',at:this.verdictAt}:null;
  }
  time(d:FreeKickDrill){return d.time-this.from;}
  clear(){this.tape.clear();this.from=0;this.wallAt=null;this.verdictAt=null;}
  begin(d:FreeKickDrill){this.clear();this.from=d.time;this.record(d,true);}
  markRelease(d:FreeKickDrill){if(d.released)this.tape.markInput(this.time(d),d.shooterPose,d.ball,d.keeper.pose);}
  record(d:FreeKickDrill,force=false){
    const at=this.time(d),wall=d.world.touchedWall&&this.wallAt===null,verdict=d.result!==null&&this.verdictAt===null;
    if(wall)this.wallAt=at;
    if(verdict)this.verdictAt=at;
    this.tape.record(at,d.shooterPose,d.ball,d.phase==='flight'||d.phase==='result',force||wall||verdict,d.keeper.pose);
  }
  sample(...args:Parameters<HeaderReplayBuffer['sample']>){return this.tape.sample(...args);}
}
