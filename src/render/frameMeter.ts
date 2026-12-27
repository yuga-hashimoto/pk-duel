const CAPACITY=240,MIN_SAMPLES=30,MIN_MS=500;
export interface GameplayFrameReport { fps:number; p95Ms:number; samples:number }

/** Recent animation-frame cadence during actual live gameplay, not a hardware benchmark. */
export class GameplayFrameMeter {
  private continuous=false;
  private readonly intervals=new Float64Array(CAPACITY);
  private count=0;private next=0;
  /** Exclude the interval spanning a menu, suspension, or other non-gameplay phase. */
  interrupt():void {this.continuous=false;}
  observe(milliseconds:number,active:boolean):number|null {
    if(!active){this.interrupt();return null;}
    if(!this.continuous){this.continuous=true;return null;}
    if(!Number.isFinite(milliseconds)||milliseconds<=0)return null;
    this.intervals[this.next]=milliseconds;this.next=(this.next+1)%CAPACITY;
    this.count=Math.min(CAPACITY,this.count+1);
    return milliseconds;
  }
  report():GameplayFrameReport|null {
    if(this.count<MIN_SAMPLES)return null;
    const samples=Array.from(this.intervals.subarray(0,this.count));
    const total=samples.reduce((sum,ms)=>sum+ms,0);
    if(total<MIN_MS)return null;
    samples.sort((a,b)=>a-b);
    return {fps:1000*this.count/total,p95Ms:samples[Math.ceil(this.count*.95)-1]!,samples:this.count};
  }
}
