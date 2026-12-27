import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {releaseReport,releaseFeedbackKey} from './releaseReport';
import {initPhysics,PkWorld} from './world';
import {KickSim,idleInput} from './session';
import {makeSim,play} from './testkit';
import {PLAIN_SHOOTER} from './cards/skills';

describe('release timing report',()=>{
  it('relates the measured decision to actual contact and the ideal, without penalizing an early decision',()=>{
    expect(releaseReport(-.2,.04)).toEqual({beforeContactMs:300,idealBeforeContactMs:100,lateWindowMs:40,penalty:false});
  });
  it('uses the actual raw accuracy window instead of comparing rounded displayed milliseconds',()=>{
    expect(releaseReport(.0403,.0403)).toMatchObject({lateWindowMs:40,penalty:false});
    expect(releaseReport(.0404,.0403)).toEqual({beforeContactMs:60,idealBeforeContactMs:100,lateWindowMs:40,penalty:true});
  });
  it('uses the real effective accuracy limit in the practice chip instead of base difficulty',()=>{
    expect(releaseFeedbackKey(releaseReport(.05,.064)!)).toBe('perfect');
    expect(releaseFeedbackKey(releaseReport(.05,.044)!)).toBe('late');
    expect(releaseFeedbackKey(releaseReport(-.3,.044)!)).toBe('early');
    expect(releaseFeedbackKey(releaseReport(.0404,.0403)!)).toBe('late');
  });
  it('does not report invalid timing and never presents a negative lead for contact within a frame',()=>{
    expect(releaseReport(NaN,.04)).toBeNull();expect(releaseReport(.02,-1)).toBeNull();
    expect(releaseReport(.1000001,.04)?.beforeContactMs).toBe(0);
  });
});

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld()});
afterAll(()=>world.dispose());
it('obtains the measured release and current skill-dependent accuracy window from a real kick',()=>{
  const base=makeSim(world,'pro',7,'shooter');
  const sim=new KickSim({...base.o,skill:{shooter:{...PLAIN_SHOOTER,timing:.02}}});
  const result=play(sim,s=>({...idleInput(),start:true,shot:s.armed&&!s.locked&&s.t>-.15?{technique:'inside',aim:{x:2,y:1},power:.8,curl:0}:null}));
  expect(result.timingErrorMs).not.toBeNull();
  expect(sim.releaseAnalysis).toMatchObject({lateWindowMs:64,penalty:false});
  expect(sim.releaseAnalysis!.beforeContactMs).toBeCloseTo(100-result.timingErrorMs!,0);
  const none=makeSim(world,'pro',8,'shooter');play(none,()=>({...idleInput(),start:true}));
  expect(none.releaseAnalysis).toBeNull();
});
