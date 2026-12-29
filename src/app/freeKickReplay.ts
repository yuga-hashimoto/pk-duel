import {HeaderReplayBuffer} from './headerReplay';
import type {FreeKickDrill} from '../core/freeKickDrill';

/** A free kick uses the same bounded 60Hz two-rig recording as guarded
 * crosses. Its non-negative clock starts at the actual run-up start, not
 * the kick at t=0. The physical world is never stepped by reading this tape. */
export class FreeKickReplay{
  private readonly tape=new HeaderReplayBuffer(true);
  private from=0;
  get ready(){return this.tape.ready;}
  get start(){return this.tape.start;}
  get end(){return this.tape.end;}
  get inputTime(){return this.tape.inputTime;}
  get contactTime(){return this.tape.contactTime;}
  time(d:FreeKickDrill){return d.time-this.from;}
  clear(){this.tape.clear();this.from=0;}
  begin(d:FreeKickDrill){this.clear();this.from=d.time;this.record(d,true);}
  markRelease(d:FreeKickDrill){if(d.released)this.tape.markInput(this.time(d),d.shooterPose,d.ball,d.keeper.pose);}
  record(d:FreeKickDrill,force=false){
    this.tape.record(this.time(d),d.shooterPose,d.ball,d.phase==='flight'||d.phase==='result',force,d.keeper.pose);
  }
  sample(...args:Parameters<HeaderReplayBuffer['sample']>){return this.tape.sample(...args);}
}
