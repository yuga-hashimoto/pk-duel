import {afterAll,beforeAll,expect,it} from 'vitest';
import {BALL_R,DT,GOAL_HALF_W} from './constants';
import {HeaderDrill,HeaderMotion,HEADER_CONTACT_REACH,HEADER_DIVE_CONTACT,headerForehead} from './headerDrill';
import {PkWorld,initPhysics} from './world';
import {gradeHeaderTarget} from './headerTarget';
import {Fk} from './pose';
import {Vector3} from 'three';
let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});afterAll(()=>world.dispose());
const run=(offset:number|null,aim:-1|0|1,side:-1|1=1,arrival=1.4)=>{
  const d=new HeaderDrill(world,{side,arrival});d.serve();
  for(let i=0;i<700&&!d.result;i++){
    if(offset!==null&&d.time>=arrival-HEADER_DIVE_CONTACT+offset&&d.inputAt===null)d.dive(aim);
    d.step();
  }
  return d;
};
it('a dive redirects only when the flying ball reaches the actual posed forehead',()=>{
  const d=run(0,0);expect(d.contact).not.toBeNull();
  const contact=d.contact!;expect(Math.hypot(contact.ball.x-contact.forehead.x,contact.ball.y-contact.forehead.y,contact.ball.z-contact.forehead.z)).toBeLessThanOrEqual(BALL_R+HEADER_CONTACT_REACH+.001);
  expect(contact.forehead).toEqual(headerForehead(contact.pose));
  expect(d.result).toBe('goal');expect(world.crossing).not.toBeNull();
  const joints=new Fk().update(contact.pose);expect(joints.pos.hips.z-joints.pos.head.z).toBeGreaterThan(.45);
  expect(joints.pos.hips.y).toBeGreaterThan(.8);expect(Math.abs(joints.pos.hips.y-joints.pos.head.y)).toBeLessThan(.5);
});
it('early, late and absent dives cannot score merely by pressing a button',()=>{
  for(const offset of [-.5,.35,null]){const d=run(offset,0);expect(d.contact).toBeNull();expect(d.result).toBe('noContact');}
});
it('aiming changes the actual ball crossing and source side changes the lofted ball, not the success rule',()=>{
  const left=run(0,-1,-1,1.25);expect(left.result).toBe('goal');const x=world.crossing!.x;
  const right=run(0,1,1,1.55);expect(right.result).toBe('goal');
  expect(x).toBeLessThan(-1);expect(world.crossing!.x).toBeGreaterThan(1);expect(Math.abs(world.crossing!.x)).toBeLessThan(GOAL_HALF_W);
});
it('the central timing cue stays playable across the entire randomized feed range',()=>{
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const)for(let n=0;n<=24;n++){
    const arrival=1.25+n*.4/24;const d=run(-.05,aim,side,arrival);
    expect(d.result,`${side} ${aim} ${arrival}`).toBe('goal');expect(d.contact).not.toBeNull();
  }
});
it('a new serve resets state and a dive cannot be re aimed after commitment',()=>{
  const d=new HeaderDrill(world,{side:1,arrival:1.4});expect(d.dive(0)).toBe(false);d.serve();
  for(let i=0;i<Math.round((1.4-HEADER_DIVE_CONTACT)/DT);i++)d.step();
  expect(d.dive(-1)).toBe(true);expect(d.dive(1)).toBe(false);expect(d.inputAt).not.toBeNull();
  d.serve();expect(d.inputAt).toBeNull();expect(d.result).toBeNull();expect(d.contact).toBeNull();expect(d.time).toBe(0);
});

it('never teleports or snaps ball orientation when the forehead connects',()=>{
  const d=new HeaderDrill(world,{side:1,arrival:1.4});d.serve();
  for(let i=0;i<300&&!d.contact;i++){if(d.time>=1.4-HEADER_DIVE_CONTACT&&d.inputAt===null)d.dive(0);d.step();}
  expect(d.contact).not.toBeNull();
  expect(d.ball.pos).toEqual(d.contact!.ball);
  const a=d.incoming.quat,b=d.ball.quat;expect(Math.abs(a.reduce((sum,x,i)=>sum+x*b[i]!,0))).toBeCloseTo(1,4);
});
it('the dive and braced landing keep head, hands and boots above the pitch for all aims',()=>{
  const motion=new HeaderMotion(),fk=new Fk(),p=new Vector3();
  for(const aim of [-1,0,1] as const)for(let i=0;i<=130;i++){
    const t=i*DT;fk.update(motion.update(t,aim));
    for(const b of ['head','handL','handR','footL','footR','toeL','toeR','thighL','thighR','shinL','shinR','hips','chest'] as const)expect(fk.pos[b].y,`${aim} ${t} ${b}`).toBeGreaterThanOrEqual(.024);
    for(const [l,r] of [['handL','handR'],['footL','footR'],['shinL','shinR']] as const)expect(fk.pos[r].x-fk.pos[l].x,`${aim} ${t} crossed ${l}`).toBeGreaterThan(.05);
    for(const b of ['footL','footR'] as const)expect(fk.point(b,0,-.055,.14,p).y,`${aim} ${t} ${b} sole`).toBeGreaterThanOrEqual(-.015);
  }
});
it('both cross directions and all three aims have a readable timing window',()=>{
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const){
    const good=[];for(let ms=-120;ms<=120;ms+=20)if(run(ms/1000,aim,side,1.45).contact)good.push(ms);
    expect(good.length,`${side} ${aim}: ${good}`).toBeGreaterThanOrEqual(4);
  }
});

it('plays the real post-goal flight into the net while the counted result stays immutable',()=>{
  const d=run(0,0);expect(d.result).toBe('goal');const impact={...d.ball.pos};expect(d.tailActive).toBe(true);
  for(let i=0;i<100;i++)d.step();
  expect(d.result).toBe('goal');expect(d.tailActive).toBe(false);expect(d.ball.pos).not.toEqual(impact);
});
it('the incoming cross reaches the forehead in front of, not through, the arms or torso',()=>{
  const fk=new Fk();
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const){
    const d=new HeaderDrill(world,{side,arrival:1.4});d.serve();
    for(let i=0;i<250&&!d.contact&&!d.result;i++){
      if(d.inputAt===null&&d.time>=1.4-HEADER_DIVE_CONTACT)d.dive(aim);
      d.step();fk.update(d.pose);const p=d.ball.pos;
      for(const bone of ['chest','hips','handL','handR','footL','footR'] as const){
        const v=fk.pos[bone],radius=bone==='chest'||bone==='hips'?.15:.06;
        expect(Math.hypot(p.x-v.x,p.y-v.y,p.z-v.z),`${side} ${aim} ${bone} at ${d.time}`).toBeGreaterThan(BALL_R+radius);
      }
    }
    expect(d.contact).not.toBeNull();
  }
});
it('an interrupted cross is discarded without a result and can start again from a clean serve',()=>{
  const d=new HeaderDrill(world,{side:1,arrival:1.4});d.serve();for(let i=0;i<60;i++)d.step();d.dive(0);
  d.interrupt();expect(d.active).toBe(false);expect(d.result).toBeNull();expect(d.contact).toBeNull();expect(d.time).toBe(0);expect(d.inputAt).toBeNull();
  for(let i=0;i<300;i++)d.step();expect(d.time).toBe(0);expect(d.result).toBeNull();d.serve();expect(d.active).toBe(true);
});

it('real goal-line crossings, rather than the selected aim, judge all three header targets',()=>{
  for(const target of [-1,0,1] as const){
    const d=run(-.05,target);expect(d.result).toBe('goal');
    expect(gradeHeaderTarget(target,d.result!,world.crossing)).toEqual({grade:'hit',actual:target});
    const wrong=target===1?-1:1;
    const e=run(-.05,wrong);expect(e.result).toBe('goal');
    expect(gradeHeaderTarget(target,e.result!,world.crossing)).toEqual({grade:'wrongLane',actual:wrong});
  }
  const d=run(null,0);expect(gradeHeaderTarget(0,d.result!,world.crossing)).toEqual({grade:'miss',actual:null});
});

it('only suggests a timing adjustment after a genuinely missed contact',()=>{
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const)for(const arrival of [1.251,1.349,1.401,1.547,1.649]){
    expect(run(-.5,aim,side,arrival).timingHint).toBe('later');
    expect(run(.35,aim,side,arrival).timingHint).toBe('earlier');
    expect(run(-.05,aim,side,arrival).timingHint).toBeNull();
    expect(run(null,aim,side,arrival).timingHint).toBe('noInput');
  }
});
it('does not reveal a timing hint before adjudication or across repeated and interrupted crosses',()=>{
  const d=run(-.5,0);expect(d.timingHint).toBe('later');
  d.serve();expect(d.timingHint).toBeNull();d.dive(0);expect(d.timingHint).toBeNull();
  d.interrupt();expect(d.timingHint).toBeNull();
});

it('reports the actual accepted dive-to-forehead timing only after adjudication',()=>{
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const){
    const d=run(-.05,aim,side,1.4);
    expect(d.result).toBe('goal');
    expect(d.contactLeadMs).toBe(Math.round((d.contact!.time-d.inputAt!)*1000));
    expect(d.contactLeadMs).toBeGreaterThan(0);
    d.serve();expect(d.contactLeadMs).toBeNull();
    d.dive(aim);expect(d.contactLeadMs).toBeNull();
    d.interrupt();expect(d.contactLeadMs).toBeNull();
  }
  for(const offset of [-.5,.35,null])expect(run(offset,0).contactLeadMs).toBeNull();
  const d=new HeaderDrill(world,{side:1,arrival:1.4});d.serve();
  for(let i=0;i<300&&!d.contact;i++){
    if(d.inputAt===null&&d.time>=1.4-HEADER_DIVE_CONTACT-.05)d.dive(0);
    d.step();
  }
  expect(d.contact).not.toBeNull();expect(d.result).toBeNull();
  expect(d.contactLeadMs).toBeNull();
});
