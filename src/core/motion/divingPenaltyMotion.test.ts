import {Vector3} from 'three';
import {expect,it} from 'vitest';
import {BALL_R,DT,SPOT_Z} from '../constants';
import {Fk} from '../pose';
import type {Foot,Technique} from '../types';
import {ShooterMotion,type ShooterPlan} from './shooterMotion';

const ball=new Vector3(0,BALL_R,SPOT_Z);
const plan=(foot:Foot,scale:number,form:ShooterPlan['form']):ShooterPlan=>({foot,scale,form,duration:1.9,angle:.12,stutters:[],bounce:.5,tell:1,tellLead:.44,deception:{fakeX:-2.5,gaze:.65,shoulders:.5}});
const techniques:Technique[]=['inside','instep','curl','outside','knuckle','low','panenka'];

it('dives into the stationary PK ball with the forehead, not either boot, at the existing contact time',()=>{
  const fk=new Fk(),p=new Vector3(),toe=new Vector3(),normal=new Vector3();
  for(const foot of ['right','left'] as const)for(const scale of [.9,1,1.1])for(const [i,technique] of techniques.entries()){
    const input={aim:{x:i%2?2.8:-2.8,y:i%3?.8:2},power:.8,technique},m=new ShooterMotion(plan(foot,scale,'divingHeader'),technique),c=new ShooterMotion(plan(foot,scale,'classic'),technique);
    const step=(dt:number)=>{m.step(dt,input);c.step(dt,input);expect(m.cues).toEqual(c.cues);};
    let previous:Vector3|null=null;
    while(m.t<-DT){step(DT);if(m.t>-.58){fk.update(m.pose);const head=fk.point('head',0,.175,.083,p);if(previous)expect(head.distanceTo(previous),'continuous forehead').toBeLessThan(.16);previous=head.clone();}}
    step(-m.t);fk.update(m.pose);fk.point('head',0,.175,.083,p);normal.set(0,0,1).applyQuaternion(fk.rot.head);
    expect(p.distanceTo(ball),'forehead-ball tangent').toBeCloseTo(BALL_R,2);
    expect(ball.clone().sub(p).dot(normal)).toBeGreaterThan(BALL_R-.015);
    expect(fk.pos.hips.z-fk.pos.head.z).toBeGreaterThan(.45);
    expect(fk.pos.hips.y).toBeLessThan(.55);
    for(const side of ['L','R'] as const){fk.point('foot'+side as 'footL'|'footR',0,-.055,.14,toe);expect(toe.distanceTo(ball)).toBeGreaterThan(.55);expect(fk.pos['foot'+side as 'footL'|'footR'].y).toBeGreaterThan(.035);}
    expect(m.pose.root).not.toEqual(c.pose.root);
    for(let j=0;j<150;j++){step(DT);fk.update(m.pose);expect([...m.pose.root,...Object.values(m.pose.rot).flat()].every(Number.isFinite)).toBe(true);expect(fk.pos.head.y).toBeGreaterThan(.06);}
  }
});

it('keeps the final dive and recovery continuous with hands and boots away from the ball',()=>{
  const fk=new Fk(),last=new Fk(),ball=new Vector3(0,BALL_R,SPOT_Z),input={aim:{x:2.6,y:1.1},power:.8,technique:'low' as const};
  const m=new ShooterMotion(plan('left',.93,'divingHeader'),input.technique);
  let prev:typeof m.pose|null=null,minToe=Infinity,minHand=Infinity,maxStep=0,at="";
  while(m.t<1.36){m.step(DT,input);if(m.t<-.65)continue;fk.update(m.pose);
    for(const side of ['L','R'] as const){
      const toe=fk.point(side==='L'?'footL':'footR',0,-.055,.14,new Vector3());
      if(toe.y<minToe){minToe=toe.y;at=`${side} ${m.t}`;}minHand=Math.min(minHand,fk.pos[side==='L'?'handL':'handR'].y);
      if(Math.abs(m.t)<.03){expect(toe.distanceTo(ball)).toBeGreaterThan(.5);expect(fk.pos[side==='L'?'handL':'handR'].distanceTo(ball)).toBeGreaterThan(.23);}
    }
    if(prev){last.update(prev);maxStep=Math.max(maxStep,...Object.keys(fk.pos).map(k=>fk.pos[k as keyof typeof fk.pos].distanceTo(last.pos[k as keyof typeof last.pos])));}
    prev=structuredClone(m.pose);
  }
  expect(minToe,at).toBeGreaterThan(-.01);expect(minHand).toBeGreaterThan(.035);expect(maxStep).toBeLessThan(.16);
});
