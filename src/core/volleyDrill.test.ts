import {afterAll,beforeAll,expect,it} from 'vitest';
import {Vector3} from 'three';
import {BALL_R} from './constants';
import {HeaderDrill} from './headerDrill';
import {Fk} from './pose';
import {PkWorld,initPhysics} from './world';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
const run=(side:-1|1,aim:-1|0|1,arrival:number,offset:number|null,guard?:-1|0|1)=>{
  const d=new HeaderDrill(world,{side,arrival,...(guard===undefined?{}:{guard})},'volley');
  d.serve();
  for(let i=0;i<700&&!d.result;i++){
    if(offset!==null&&d.inputAt===null&&d.time>=arrival-.32+offset)d.dive(aim);
    d.step();
  }
  return d;
};

it('redirects both low cross directions using the actual raised instep, not the forehead',()=>{
  const fk=new Fk(),v=new Vector3();
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const)for(const arrival of [1.25,1.4,1.65]){
    const d=run(side,aim,arrival,-.03);
    expect(d.contact?.boot,`${side} ${aim} ${arrival}`).toBeDefined();
    const c=d.contact!;
    const actual=fk.update(c.pose).point(side===1?'footR':'footL',side===1?.003:-.003,.01,.075,v);
    expect(actual.distanceTo(new Vector3(c.boot!.x,c.boot!.y,c.boot!.z))).toBeLessThan(.001);
    expect(actual.distanceTo(new Vector3(c.ball.x,c.ball.y,c.ball.z))).toBeLessThanOrEqual(BALL_R+.045);
    expect(c.ball.y).toBeGreaterThan(.25);
    expect(c.ball.y).toBeLessThan(.95);
    expect(actual.distanceTo(fk.pos.head)).toBeGreaterThan(.65);
    expect(d.result).toBe('goal');
    if(aim!==0)expect(Math.sign(world.crossing!.x)).toBe(aim);
    if(aim===0)expect(Math.abs(world.crossing!.x)).toBeLessThan(.5);
  }
});
it('cannot score from an absent, early or late volley input',()=>{
  for(const side of [-1,1] as const)for(const offset of [-.5,.35,null]){
    const d=run(side,0,1.4,offset);
    expect(d.result).toBe('noContact');expect(d.contact).toBeNull();
  }
});
it('has a readable contact window, and transfers the exact physical ball position',()=>{
  for(const side of [-1,1] as const){
    const good=[];for(let ms=-120;ms<=120;ms+=20)if(run(side,0,1.4,ms/1000).contact)good.push(ms);
    expect(good.length,`side ${side}: ${good}`).toBeGreaterThanOrEqual(4);
    const d=new HeaderDrill(world,{side,arrival:1.4},'volley');d.serve();
    for(let i=0;i<300&&!d.contact;i++){
      if(d.inputAt===null&&d.time>=1.4-.32-.03)d.dive(0);
      d.step();
    }
    expect(d.contact).not.toBeNull();expect(d.ball.pos).toEqual(d.contact!.ball);
  }
});
it('preserves a planted support boot and physically plausible fixed-length legs through the volley',()=>{
  const d=new HeaderDrill(world,{side:1,arrival:1.4},'volley'),fk=new Fk(),v=new Vector3();
  d.serve();while(d.time<.95)d.step();d.dive(0);
  const start=d.time;
  for(let i=0;i<110;i++){
    d.step();fk.update(d.pose);
    for(const b of ['footR','footL'] as const)expect(fk.point(b,0,-.055,.14,v).y).toBeGreaterThanOrEqual(-.015);
    if(d.time-start<=.42){expect(fk.pos.footL.y).toBeCloseTo(.08,2);expect(fk.pos.footL.x).toBeLessThan(-.12);}
    expect(fk.pos.footR.x-fk.pos.footL.x).toBeGreaterThan(.10);
  }
});

it('scores the open lane and allows actual goalkeeper saves on guarded volleys',()=>{
  for(const side of [-1,1] as const)for(const guard of [-1,0,1] as const){
    const saved=run(side,guard,1.4,-.03,guard);
    expect(saved.contact?.boot).toBeDefined();
    expect(saved.result,`guard ${guard} from ${side}`).toBe('saved');
    expect(world.touchedKeeper).toBe(true);
    const open=run(side,guard===1?-1:1,1.4,-.03,guard);
    expect(open.result).toBe('goal');expect(world.touchedKeeper).toBe(false);
  }
});
it('keeps every randomized cross playable and the incoming ball away from other body parts',()=>{
  const fk=new Fk();
  for(const side of [-1,1] as const)for(const aim of [-1,0,1] as const)for(let n=0;n<=24;n++){
    const arrival=1.25+n*.4/24;
    const d=new HeaderDrill(world,{side,arrival},'volley');d.serve();
    for(let i=0;i<300&&!d.contact&&!d.result;i++){
      if(d.inputAt===null&&d.time>=arrival-.35)d.dive(aim);
      d.step();fk.update(d.pose);const p=d.ball.pos;
      for(const bone of ['head','chest','hips','handL','handR',side===1?'footL':'footR'] as const){
        const v=fk.pos[bone],r=bone==='chest'||bone==='hips'?.15:.06;
        expect(Math.hypot(p.x-v.x,p.y-v.y,p.z-v.z),`${side} ${aim} ${arrival} ${bone} ${d.time}`).toBeGreaterThan(BALL_R+r);
      }
    }
    expect(d.contact?.boot,`${side} ${aim} ${arrival}`).toBeDefined();
  }
});
