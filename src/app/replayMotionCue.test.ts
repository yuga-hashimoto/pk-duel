import {expect,it} from 'vitest';
import {initPhysics,PkWorld} from '../core/world';
import {KickSim,type Input} from '../core/session';
import {DIFFICULTIES} from '../core/difficulty';
import {takerProfile,goalieProfile,STARTERS} from '../core/cards';
import {habits} from '../core/stats';
import {ReplayBuffer} from './replay';
it('records the real keeper load cue before the strike for inspection without altering trajectory',async()=>{
  await initPhysics();
  const world=new PkWorld(),seed=(Math.imul(17,1664525)+1013904223)>>>0;
  const sim=new KickSim({world,cfg:DIFFICULTIES.pro,seed,habits:habits([]),pressure:0,shooter:takerProfile(STARTERS.takers[0]!),keeper:goalieProfile('mizuno'),human:'shooter',playerFoot:'right',technique:null,runUp:'normal'});
  const buffer=new ReplayBuffer();
  let odd=false;
  for(let i=0;i<1600&&!sim.result;i++){
    const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
    if(sim.armed&&!sim.locked&&sim.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
    sim.step(input);odd=!odd;if(sim.t<4.2&&(odd||sim.events.length))buffer.record(sim);
  }
  expect(sim.result).not.toBeNull();
  const before=JSON.stringify(sim.result);
  let seen=false;
  for(let t=buffer.start;t<Math.min(.15,buffer.end);t+=.01){
    const f=buffer.at(t);if(f&&(f.k<.5?f.a:f.b).load){seen=true;break;}
  }
  expect(seen).toBe(true);expect(JSON.stringify(sim.result)).toBe(before);
});
