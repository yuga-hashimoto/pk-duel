import {expect,it} from 'vitest';
import {initPhysics,PkWorld} from '../core/world';
import {KickSim,type Input} from '../core/session';
import {DIFFICULTIES} from '../core/difficulty';
import {takerProfile,goalieProfile} from '../core/cards';
import {habits} from '../core/stats';
import {PLANT_T} from '../core/constants';
import {ReplayBuffer} from './replay';

it('retains the first stride of a long CPU run-up even when practice waits after the result',async()=>{
  await initPhysics();
  const world=new PkWorld();
  const input:Input={start:false,look:0,feint:0,shot:null,dive:null,pending:null};
  try{
    for(const cpuRunUp of ['normal','long','stop','hop','short'] as const){
      const sim=new KickSim({world,cfg:DIFFICULTIES.pro,seed:17,habits:habits([]),pressure:0,shooter:takerProfile('ragna'),keeper:goalieProfile('mizuno'),human:'keeper',playerFoot:'right',technique:'instep',cpuRunUp});
      const first=sim.t,b=new ReplayBuffer();
      let odd=false;
      // Same capture cadence as the controller; an inspection can be opened
      // after the result screen has been sitting long enough to fill the tape.
      for(let i=0;i<1800&&sim.t<4.2;i++){
        sim.step(input);odd=!odd;if(sim.t<4.2&&(odd||sim.events.length))b.record(sim);
      }
      expect(sim.result,cpuRunUp).not.toBeNull();
      expect(b.start,cpuRunUp).toBeCloseTo(first,1);
      expect(b.end,cpuRunUp).toBeGreaterThan(4.16);
      expect(b.plantTime,cpuRunUp).toBe(PLANT_T);
      const contact=b.at(0);expect(contact,cpuRunUp).not.toBeNull();
      expect(contact!.a.t).toBeLessThanOrEqual(0);
      expect(contact!.b.t).toBeGreaterThanOrEqual(0);
      expect(b.soundBetween(-.05,.05)).toBe('kick');
    }
  }finally{world.dispose();}
});
