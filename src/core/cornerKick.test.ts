import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {beginCornerChallenge} from './cornerChallenge';
import {CORNER_KICK_AT,CornerTaker,cornerFoot,cornerSpot} from './cornerTaker';
import {BALL_R,DT} from './constants';
import {HeaderDrill,type CrossTechnique,type HeaderAim} from './headerDrill';
import {Rng} from './rng';
import {PkWorld,initPhysics} from './world';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
const SIDES=[-1,1] as const,SWINGS=['in','out'] as const,AIMS=[-1,0,1] as const;
/** Timing around which each finish connects, before the feed arrives. */
const LEAD={header:.47,volley:.38};
const run=(technique:CrossTechnique,side:-1|1,swing:'in'|'out',arrival:number,aim:HeaderAim,offset:number|null,guard:HeaderAim=1)=>{
  const d=new HeaderDrill(world,{side,arrival,guard,corner:{swing}},technique);d.serve();
  for(let i=0;i<1400&&!d.result;i++){
    if(offset!==null&&d.inputAt===null&&d.time>=d.arrivalAt-LEAD[technique]+offset)d.dive(aim);
    d.step();
  }
  return d;
};

it('rests in the corner arc until the strike, then rises and bends into the box',()=>{
  for(const side of SIDES)for(const swing of SWINGS){
    const d=new HeaderDrill(world,{side,arrival:2,guard:0,corner:{swing}});d.serve();
    const spot=cornerSpot(side);
    expect(Math.hypot(Math.abs(spot.x)-34,spot.z)).toBeLessThan(1);expect(d.ball.pos).toEqual(spot);
    while(d.time<CORNER_KICK_AT-2*DT){d.step();expect(d.ball.pos).toEqual(spot);expect(d.dive(0)).toBe(false);}
    let apex=0,bend=0;
    const chord=(t:number)=>spot.z+(d.target.z-spot.z)*t/2;
    while(d.time<d.arrivalAt){d.step();const t=d.time-d.kickAt,p=d.ball.pos;apex=Math.max(apex,p.y);bend=Math.abs(p.z-chord(t))>Math.abs(bend)?p.z-chord(t):bend;expect(p.z).toBeGreaterThan(0);expect(p.y).toBeGreaterThanOrEqual(BALL_R);}
    expect(apex).toBeGreaterThan(3.5);expect(apex).toBeLessThan(8);
    // An inswinger bulges away from goal before it turns in; an outswinger the other way.
    expect(Math.sign(bend)).toBe(swing==='in'?1:-1);expect(Math.abs(bend)).toBeGreaterThan(.9);
    expect(Math.hypot(d.ball.pos.x-d.target.x,d.ball.pos.y-d.target.y,d.ball.pos.z-d.target.z)).toBeLessThan(.3);
  }
});
describe.each(['header','volley'] as const)('%s from a corner',technique=>{
  it.each(SIDES.flatMap(side=>SWINGS.map(swing=>({side,swing}))))('has a humane window from $side $swing for every lane and flight time',({side,swing})=>{
    for(const aim of AIMS)for(const arrival of [1.9,2.05,2.25]){
      const good:number[]=[];for(let ms=-100;ms<=100;ms+=20)if(run(technique,side,swing,arrival,aim,ms/1000).contact)good.push(ms);
      expect(good.length,`${aim} ${arrival}: ${good}`).toBeGreaterThanOrEqual(4);
      const d=run(technique,side,swing,arrival,aim,0);
      // A keeper committed right leaves the other lanes open.
      if(aim!==1)expect(d.result,`${aim} ${arrival}`).toBe('goal');
    }
  },60000);
  it('cannot score unattended, early or late',()=>{
    for(const side of SIDES)for(const swing of SWINGS)for(const offset of [null,-.6,.4]){
      const d=run(technique,side,swing,2.05,0,offset,0);
      expect(d.contact).toBeNull();expect(d.result).toBe('noContact');
    }
  });
});
it('lets the keeper stop most shots hit into the committed lane',()=>{
  let saved=0,total=0;
  for(const side of SIDES)for(const swing of SWINGS)for(const arrival of [1.9,2.05,2.25])for(const guard of AIMS){saved+=Number(run('header',side,swing,arrival,guard,0,guard).result==='saved');total++;}
  expect(saved/total).toBeGreaterThan(.8);
},60000);
it('commits the keeper without reading the chosen lane',()=>{
  const roots=AIMS.map(aim=>{
    const d=new HeaderDrill(world,{side:1,arrival:2,guard:-1,corner:{swing:'in'}});d.serve();
    const seen=[[...d.keeperPose.root]];
    while(d.time<d.arrivalAt-.2){if(d.time>=d.arrivalAt-LEAD.header)d.dive(aim);d.step();seen.push([...d.keeperPose.root]);}
    expect(seen[0]![0]).toBeLessThan(-.3);
    return seen;
  });
  expect(roots[1]).toEqual(roots[0]);expect(roots[2]).toEqual(roots[0]);
});
it('plans five corners with alternating sides and every keeper lane',()=>{
  for(let seed=1;seed<40;seed++)for(const first of SIDES){
    const rng=new Rng(seed);
    const run=beginCornerChallenge(()=>rng.next(),first);
    expect(run.feeds.map(f=>f.side)).toEqual([first,-first,first,-first,first]);
    expect(new Set(run.feeds.map(f=>f.guard)).size).toBe(3);
    for(const f of run.feeds){expect(f.arrival).toBeGreaterThanOrEqual(1.9);expect(f.arrival).toBeLessThanOrEqual(2.25);expect(['in','out']).toContain(f.corner?.swing);}
  }
});
it('poses the taker as a function of time, striking at the ball',()=>{
  expect([cornerFoot(1,'out'),cornerFoot(1,'in'),cornerFoot(-1,'in'),cornerFoot(-1,'out')]).toEqual(['right','left','right','left']);
  for(const side of SIDES){
    const taker=new CornerTaker(side,'out',{x:-side*17,z:1}),spot=cornerSpot(side);
    const start=[...taker.poseAt(0).root],strike=[...taker.poseAt(CORNER_KICK_AT).root];
    const far=(r:number[])=>Math.hypot(r[0]!-spot.x,r[2]!-spot.z);
    expect(far(start)).toBeGreaterThan(1.8);expect(far(strike)).toBeLessThan(1);
    expect(taker.poseAt(0).root).toEqual(start);
  }
});
