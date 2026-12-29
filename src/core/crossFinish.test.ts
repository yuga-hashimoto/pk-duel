import {afterAll,beforeAll,expect,it} from 'vitest';
import {DT} from './constants';
import {HeaderDrill,HEADER_DIVE_CONTACT,type HeaderAim} from './headerDrill';
import {initPhysics,PkWorld} from './world';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});afterAll(()=>world.dispose());
const cross=(guard:HeaderAim,aim:HeaderAim|null,offset=-.05,side:-1|1=1,arrival=1.4)=>{
  const d=new HeaderDrill(world,{side,arrival,guard});d.serve();
  for(let i=0;i<700&&!d.result;i++){
    if(aim!==null&&d.time>=arrival-HEADER_DIVE_CONTACT+offset&&d.inputAt===null)d.dive(aim);
    d.step();
  }
  return d;
};
it('the visible keeper makes real physical saves and open lanes still score',()=>{
  for(const guard of [-1,0,1] as const){
    const blocked=cross(guard,guard,-.05,-1);expect(blocked.contact).not.toBeNull();
    expect(blocked.result).toBe('saved');expect(world.touchedKeeper).toBe(true);
    expect(blocked.keeperPose.root[2]).toBeLessThan(5);
    const open=cross(guard,guard===-1?1:-1);
    expect(open.contact).not.toBeNull();expect(open.result).toBe('goal');
    expect(world.crossing).not.toBeNull();
  }
});
it('keeper starts the same action independently of the chosen direction, and no contact cannot score',()=>{
  const traces=[];
  for(const aim of [-1,0,1] as const){
    const d=new HeaderDrill(world,{side:1,arrival:1.4,guard:1});d.serve();
    const trace=[];
    for(let i=0;i<Math.floor(1.3/DT);i++){
      if(d.time>=.85&&d.inputAt===null)d.dive(aim);
      d.step();
      trace.push([...d.keeperPose.root]);
    }
    traces.push(trace);
  }
  expect(traces[0]).toEqual(traces[1]);expect(traces[1]).toEqual(traces[2]);
  const d=cross(1,null);expect(d.result).toBe('noContact');expect(world.touchedKeeper).toBe(false);
});
it('interrupting and replaying an identical feed resets both participants without changing the selected lane',()=>{
  const d=cross(-1,-1,-.05,-1);expect(d.result).toBe('saved');
  d.interrupt();expect(d.active).toBe(false);expect(d.result).toBeNull();expect(d.contact).toBeNull();expect(world.touchedKeeper).toBe(false);
  const reset=[...d.keeperPose.root];d.serve();expect(d.keeperPose.root).toEqual(reset);
  for(let i=0;i<700&&!d.result;i++){
    if(d.time>=1.4-HEADER_DIVE_CONTACT-.05&&d.inputAt===null)d.dive(-1);
    d.step();
  }
  expect(d.result).toBe('saved');
});

it('open lanes remain playable across both sides and feed speeds, and guarded goals use actual outcomes',()=>{
  let saves=0,contacts=0;
  for(const side of [-1,1] as const)for(const guard of [-1,0,1] as const)for(const arrival of [1.25,1.35,1.45,1.55,1.65]){
    const open=cross(guard,guard===-1?1:-1,-.05,side,arrival);
    expect(open.result,`${side}/${guard}/${arrival}`).toBe('goal');
    expect(world.touchedKeeper).toBe(false);
    const blocked=cross(guard,guard,-.05,side,arrival);
    if(world.touchedKeeper)contacts++;
    if(blocked.result==='saved'){saves++;expect(world.touchedKeeper).toBe(true);expect(world.outcome).toBe('saved');}
    if(blocked.result==='goal')expect(world.outcome).toBe('goal');
  }
  expect(contacts).toBeGreaterThanOrEqual(24);
  expect(saves).toBeGreaterThanOrEqual(18);
});

it('reveals the committed keeper command and actual accepted aim only after the verdict',()=>{
  const d=new HeaderDrill(world,{side:-1,arrival:1.4,guard:0});
  expect(d.guardedReview).toBeNull();d.serve();
  expect(d.guardedReview).toBeNull();
  for(let i=0;i<700&&!d.result;i++){
    if(d.time>=1.4-HEADER_DIVE_CONTACT-.05&&d.inputAt===null)d.dive(1);
    if(!d.result)expect(d.guardedReview).toBeNull();
    d.step();
  }
  expect(d.result).toBe('goal');expect(d.guardedReview).toEqual({keeper:0,aim:1});
  d.interrupt();expect(d.guardedReview).toBeNull();
  const missing=cross(-1,null);expect(missing.result).toBe('noContact');expect(missing.guardedReview).toEqual({keeper:-1,aim:null});
  const centre=cross(1,0);expect(centre.contact).not.toBeNull();expect(centre.guardedReview).toEqual({keeper:1,aim:0});
  const plain=new HeaderDrill(world,{side:1,arrival:1.4});plain.serve();
  for(let i=0;i<700&&!plain.result;i++)plain.step();
  expect(plain.result).toBe('noContact');expect(plain.guardedReview).toBeNull();
});
