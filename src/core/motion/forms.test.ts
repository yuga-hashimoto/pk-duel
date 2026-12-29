import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DT, PLANT_T } from '../constants';
import { RUN_UPS } from '../kick';
import { Fk } from '../pose';
import type { Foot, Pose } from '../types';
import { flairOf, FORM_ORDER, FORMS, type FormId } from './forms';
import { ShooterMotion, type ShooterInput, type ShooterMood, type ShooterPlan } from './shooterMotion';

const FEET: readonly Foot[] = ['right', 'left'];
const input: ShooterInput = { aim: { x: 2.3, y: 1.4 }, power: 0.8, technique: 'inside' };
/** What the game would build for a taker with this form; `over` to compare forms on equal terms. */
function plan(form: FormId, foot: Foot, over: Partial<ShooterPlan> = {}): ShooterPlan {
  const f = FORMS[form], run = RUN_UPS[f.runUp];
  return { foot, form, duration: run.duration, angle: f.angle ?? 0.5, stutters: run.stutters, holdBack: 0.34, hop: run.hop, bounce: 0.5, tell: 1, tellLead: 0.44 - run.hide, deception: { fakeX: -2.7, gaze: 0.8, shoulders: 0.5 }, ...over };
}

interface Frame { t: number; pose: Pose; cues: string; ankle: Record<'L' | 'R', Vector3>; ball: Record<'L' | 'R', Vector3> }
/** Stands for 1.5 s, runs, strikes and then lives with the result. A frame falls exactly on the contact. */
function kick(p: ShooterPlan, mood: ShooterMood = 'celebrate', technique = input.technique, control: ShooterInput = input): Frame[] {
  const m = new ShooterMotion(p, technique), fk = new Fk(), out: Frame[] = [];
  const note = () => {
    fk.update(m.pose);
    const ankle = { L: fk.pos.footL.clone(), R: fk.pos.footR.clone() };
    out.push({ t: m.t, pose: structuredClone(m.pose), cues: JSON.stringify(m.cues), ankle, ball: { L: fk.point('footL', 0, -0.055, 0.14, new Vector3()), R: fk.point('footR', 0, -0.055, 0.14, new Vector3()) } });
  };
  const step = (dt: number, frozen = false) => { m.step(dt, { ...control, technique }, frozen); note(); };
  note();
  for (let i = 0; i < 180; i++) step(DT, true);
  while (m.t < -DT) step(DT);
  step(-m.t);
  while (m.t < 0.6) step(DT);
  m.setMood(mood);
  while (m.t < 3) step(DT);
  return out;
}
const finite = (p: Pose) => [...p.root, ...Object.values(p.rot).flat()].every(Number.isFinite);
const contact = (f: readonly Frame[]) => f.find((x) => Math.abs(x.t) < 1e-9)!;
/** How differently two takers look: the furthest any joint of one is from the same joint of the other, on average over time. */
function apart(a: readonly Frame[], b: readonly Frame[]): number {
  const fa = new Fk(), fb = new Fk();
  // In step with each other from the contact, not from the first step: the run-ups are of different lengths.
  const at = (f: readonly Frame[], t: number) => f[Math.max(0, f.findIndex((x) => x.t >= t - 1e-9))]!;
  let sum = 0, n = 0, i = 0;
  for (let t = -1.6; t < 1.6; t += 0.05, i++) {
    // Standing about, the clock of the kick is still: compare what is done in the same second of waiting.
    fa.update(i < 10 ? a[i * 18]!.pose : at(a, t).pose); fb.update(i < 10 ? b[i * 18]!.pose : at(b, t).pose);
    sum += Math.max(...Object.keys(fa.pos).map((k) => fa.pos[k as keyof typeof fa.pos].distanceTo(fb.pos[k as keyof typeof fb.pos]))); n++;
  }
  return sum / n;
}

describe('forms', () => {
  it('are all there, in order, and a card always moves as big as before', () => {
    expect([...FORM_ORDER].sort()).toEqual(Object.keys(FORMS).sort()); expect(new Set(FORM_ORDER).size).toBe(29);
    const flairs = ['draven', 'han', 'aoi', 'vega', 'sorel', 'nyberg', 'okoro', 'moreau'].map(flairOf);
    for (const f of flairs) { expect(f).toBeGreaterThanOrEqual(0.75); expect(f).toBeLessThanOrEqual(1.15); }
    expect(new Set(flairs).size).toBeGreaterThan(5); expect(flairOf('aoi')).toBe(flairOf('aoi'));
  });

  describe.each(FORM_ORDER.filter(f=>!FORMS[f].headStrike))('%s', (form) => {
    it.each(FEET)('%s foot: solid on the grass, meets the ball where classic does, and tells the same truth', (foot) => {
      const mine = plan(form, foot), frames = kick(mine), classic = kick(plan(form, foot, { form: 'classic' })), K = foot === 'right' ? 'R' : 'L';
      for (const f of frames) {
        expect(finite(f.pose), `t ${f.t}`).toBe(true);
        for (const s of ['L', 'R'] as const) { expect(f.ankle[s].y, `ankle ${s} at ${f.t}`).toBeGreaterThan(0.06); expect(f.ball[s].y, `toe ${s} at ${f.t}`).toBeGreaterThan(-0.005); }
      }
      // A ball of the foot that rests on the grass stays where it is.
      let slid = 0, at = "";
      for (let i = 1; i < frames.length; i++) for (const s of ['L', 'R'] as const) {
        const a = frames[i - 1]!, b = frames[i]!;
        if (s === K && b.t > PLANT_T - 0.2 && b.t < 0.45) continue; // the swing brushes the grass
        const d = Math.hypot(b.ball[s].x - a.ball[s].x, b.ball[s].z - a.ball[s].z);
        if (a.ball[s].y < 0.028 && b.ball[s].y < 0.028 && d > slid) { slid = d; at = `${s} at ${b.t}`; }
      }
      expect(slid, `${form} ${at}`).toBeLessThan(0.012);
      if(form!=='backheel'&&form!=='toePoke')expect(contact(frames).ankle[K].distanceTo(contact(classic).ankle[K])).toBeLessThan(0.01);
      expect(frames.map((f) => f.cues)).toEqual(classic.map((f) => f.cues));
      expect(kick(mine).map((f) => f.pose)).toEqual(frames.map((f) => f.pose));
    });

    it('does not jump when the result is known, and forgets the show before the leg swings', () => {
      const frames = kick(plan(form, 'right'), 'dejected'), i = frames.findIndex((f) => f.t >= 0.6);
      const fa = new Fk(), fb = new Fk(), moved = (a: Pose, b: Pose) => { fa.update(a); fb.update(b); return Math.max(...Object.keys(fa.pos).map((k) => fa.pos[k as keyof typeof fa.pos].distanceTo(fb.pos[k as keyof typeof fb.pos]))); };
      const before = Math.max(...frames.slice(i - 6, i).map((f, j) => moved(frames[i - 7 + j]!.pose, f.pose)));
      expect(moved(frames[i]!.pose, frames[i + 1]!.pose)).toBeLessThan(before + 0.03);
      // At contact the arms are those of the usual swing: hands where classic has them.
      fa.update(contact(frames).pose); fb.update(contact(kick(plan(form, 'right', { form: 'classic' }))).pose);
      const local = (f: Fk, h: 'handL' | 'handR') => f.pos[h].clone().sub(f.pos.chest).applyQuaternion(f.rot.chest.clone().invert());
      for (const h of ['handL', 'handR'] as const) expect(local(fa, h).distanceTo(local(fb, h)), h).toBeLessThan(0.02);
    });
  });

  it('every pair looks different, with their own run-ups and with the same one', () => {
    for (const same of [false, true]) {
      const all = FORM_ORDER.map((id) => kick(plan(id, 'right', same ? { duration: 1.9, angle: 0.5, stutters: [], hop: false } : {}), 'none'));
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(apart(all[i]!, all[j]!), `${FORM_ORDER[i]} / ${FORM_ORDER[j]} ${same ? 'same run-up' : ''}`).toBeGreaterThan(0.08);
    }
  });

  it('keeps its feet with every kind of kick', () => {
    for (const technique of ['instep', 'curl', 'outside', 'low', 'panenka'] as const) for (const form of FORM_ORDER.filter(f=>f!=='backheel'&&f!=='toePoke'&&!FORMS[f].headStrike)) {
      const mine = contact(kick(plan(form, 'right'), 'none', technique)), classic = contact(kick(plan(form, 'right', { form: 'classic' }), 'none', technique));
      expect(mine.ankle.R.distanceTo(classic.ankle.R), `${form} ${technique}`).toBeLessThan(0.01);
    }
  });
});

describe('rabona', () => {
  it.each(FEET)('%s foot crosses behind the opposite planted leg and preserves truthful contact', (foot) => {
    // Rabona places the support ankle on the ball's far side; the striking
    // boot crosses behind it before reaching the same spot as an ordinary shot.
    const form = 'rabona' as const, sign = foot === 'right' ? 1 : -1;
    expect(FORMS[form]).toBeDefined();
    const frames = kick(plan(form, foot)), normal = kick(plan(form, foot, {form:'classic'}));
    const strike = foot === 'right' ? 'R' : 'L', plant = foot === 'right' ? 'L' : 'R';
    const c = contact(frames), before = frames.find(f => f.t >= -0.11)!;
    expect(c.ankle[plant].x * sign).toBeGreaterThan(0.20);
    expect(before.ankle[strike].x * sign).toBeGreaterThan(c.ankle[strike].x * sign + 0.25);
    expect(before.ankle[strike].z).toBeGreaterThan(before.ankle[plant].z + 0.18);
    expect(c.ankle[strike].x * sign).toBeLessThan(c.ankle[plant].x * sign - 0.15);
    expect(c.ankle[strike].distanceTo(contact(normal).ankle[strike])).toBeLessThan(0.01);
    expect(frames.map(f=>f.cues)).toEqual(normal.map(f=>f.cues));
  });
  it.each(FEET)('%s: keeps the crossing shins apart for every strike type and corner', foot => {
    const fk = new Fk();
    for (const technique of ['inside','instep','curl','outside','knuckle','low','panenka'] as const) {
      for (const x of [-3,0,3]) {
        const control: ShooterInput = {aim:{x,y:1.1},power:1,technique};
        const frames = kick(plan('rabona',foot),'none',technique,control);
        const normal = kick(plan('rabona',foot,{form:'classic'}),'none',technique,control);
        const strike = foot==='right'?'R':'L';
        expect(contact(frames).ankle[strike].distanceTo(contact(normal).ankle[strike]), `${technique} ${x}`).toBeLessThan(0.012);
        // Sample each shin segment, not just its endpoints; legs crossing in
        // screen projection should remain separated in depth at the strike.
        for (const frame of frames.filter(f=>f.t>=-0.20 && f.t<=0.30)) {
          fk.update(frame.pose);
          let clearance=Infinity;
          for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
            const l=fk.pos.shinL.clone().lerp(fk.pos.footL,i/10),r=fk.pos.shinR.clone().lerp(fk.pos.footR,j/10);
            clearance=Math.min(clearance,l.distanceTo(r));
          }
          expect(clearance,`${technique} ${x} at ${frame.t}`).toBeGreaterThan(0.12);
        }
      }
    }
  });

});

describe('backheel',()=>{
  it.each(FEET)('%s: heel rather than toe contacts the stationary ball, with a continuous pivot and forward swing',foot=>{
    const form='backheel' as const;
    expect(FORMS[form]).toBeDefined();
    const fk=new Fk(), prev=new Fk(), strike=foot==='right'?'R':'L', support=foot==='right'?'L':'R';
    const center=new Vector3(0,0.11,11), front=new Vector3(0,0,1);
    for(const technique of ['inside','instep','curl','outside','knuckle','low','panenka'] as const)for(const x of [-3,0,3])for(const y of [.35,2.1]){
      const control:ShooterInput={aim:{x,y},power:y<1?.65:1,technique};
      const p=plan(form,foot,{scale:y<1?.9:1.07}),frames=kick(p,'none',technique,control);
      const normal=kick({...p,form:'classic'},'none',technique,control);
      const c=contact(frames), earlier=frames.find(f=>f.t>=-.035)!;
      fk.update(c.pose);
      const heel=fk.point(`foot${strike}`,0,-.025,-.077,new Vector3());
      const toe=fk.point(`foot${strike}`,0,-.055,.14,new Vector3());
      const plant=fk.pos[`foot${support}`].clone();
      expect(heel.distanceTo(center),`${technique}/${x}`).toBeCloseTo(.11,2);
      expect(toe.distanceTo(center)).toBeGreaterThan(.27);
      expect(front.clone().applyQuaternion(fk.rot.hips).z).toBeGreaterThan(.65);
      expect(front.clone().applyQuaternion(fk.rot[`foot${strike}`]).z).toBeGreaterThan(.8);
      fk.update(earlier.pose);
      const before=fk.point(`foot${strike}`,0,-.025,-.077,new Vector3());
      expect(before.z-heel.z).toBeGreaterThan(.05);
      expect(fk.pos[`foot${support}`].distanceTo(plant)).toBeLessThan(.012);
      expect(frames.map(f=>f.cues)).toEqual(normal.map(f=>f.cues));
      // Reject the original experimental full turn: that passed heel contact
      // but crossed the shins during its planted pivot. The oblique backward
      // approach must remain separated and move continuously at every step.
      for(let n=1;n<frames.length;n++){
        const a=frames[n-1]!, b=frames[n]!;
        if(b.t<-.9||b.t>.5)continue;
        fk.update(b.pose);prev.update(a.pose);
        let clearance=Infinity;
        for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
          const l=fk.pos.shinL.clone().lerp(fk.pos.footL,i/10),r=fk.pos.shinR.clone().lerp(fk.pos.footR,j/10);
          clearance=Math.min(clearance,l.distanceTo(r));
        }
        expect(clearance,`${technique}/${x}/${y} t=${b.t}`).toBeGreaterThan(.105);
        for(const k of ['footL','footR','shinL','shinR','hips','chest','head'] as const)expect(fk.pos[k].distanceTo(prev.pos[k]),`${k} t=${b.t}`).toBeLessThan(.09);
      }
    }
  });
  it('practice run-up overrides still reach the ball with the heel', () => {
    const fk=new Fk();
    for(const [name,run] of Object.entries(RUN_UPS))for(const foot of FEET){
      const p=plan('backheel',foot,{duration:run.duration,stutters:run.stutters,hop:run.hop,tellLead:.44-run.hide});
      const frames=kick(p,'none','inside'),strike=foot==='right'?'R':'L';
      fk.update(contact(frames).pose);
      expect(fk.point(`foot${strike}`,0,-.025,-.077,new Vector3()).distanceTo(new Vector3(0,.11,11)),name).toBeCloseTo(.11,2);
      for(const frame of frames.filter(f=>f.t>=-.9&&f.t<=.5)){
        fk.update(frame.pose);
        let min=Infinity;
        for(let i=0;i<=10;i++)for(let j=0;j<=10;j++)min=Math.min(min,fk.pos.shinL.clone().lerp(fk.pos.footL,i/10).distanceTo(fk.pos.shinR.clone().lerp(fk.pos.footR,j/10)));
        expect(min,`${name} ${foot} at ${frame.t}`).toBeGreaterThan(.12);
      }
    }
  });

});

describe('futsal toe-poke',()=>{
  it.each(FEET)('%s: jabs with the front of the boot at the ball, not a shortened instep swing',foot=>{
    const form='toePoke' as const, fk=new Fk(), previous=new Fk(), strike=foot==='right'?'R':'L', plant=foot==='right'?'L':'R';
    // The foremost slice of the actual generated boot is at z=.205m.
    const tip=(f:Fk)=>f.point(`foot${strike}`,foot==='right'?.004:-.004,-.053,.205,new Vector3());
    const ball=new Vector3(0,.11,11), forward=new Vector3(0,0,1);
    for(const technique of ['inside','instep','curl','outside','knuckle','low','panenka'] as const)
      for(const x of [-3,0,3])for(const y of [.35,2.1]){
        const control:ShooterInput={aim:{x,y},power:y<1?.65:1,technique};
        const own=plan(form,foot,{scale:y<1?.9:1.07}), frames=kick(own,'none',technique,control);
        const standard=kick({...own,form:'classic'},'none',technique,control);
        fk.update(contact(frames).pose);
        const end=tip(fk), shoe=forward.clone().applyQuaternion(fk.rot[`foot${strike}`]);
        const support=fk.pos[`foot${plant}`].clone();
        expect(end.distanceTo(ball),`${technique}/${x}/${y}`).toBeCloseTo(.11,2);
        expect(ball.clone().sub(end).normalize().dot(shoe)).toBeGreaterThan(.95);
        expect(shoe.z).toBeLessThan(-.8);
        const heel=fk.point(`foot${strike}`,0,-.025,-.077,new Vector3());
        expect(heel.distanceTo(ball)).toBeGreaterThan(.3);
        fk.update(frames.find(f=>f.t>=-.035)!.pose);
        expect(tip(fk).z-end.z).toBeGreaterThan(.055);
        expect(fk.pos[`foot${plant}`].distanceTo(support)).toBeLessThan(.012);
        expect(frames.map(f=>f.cues)).toEqual(standard.map(f=>f.cues));
        // Foot contact is a forward jab, with no intersecting shins or teleport.
        for(let i=1;i<frames.length;i++){
          const a=frames[i-1]!, b=frames[i]!; if(b.t<-.2||b.t>.42)continue;
          fk.update(b.pose);previous.update(a.pose);
          if(b.t<-.005)expect(tip(fk).distanceTo(ball)).toBeGreaterThan(.11);
          let clearance=Infinity;
          for(let j=0;j<=10;j++)for(let k=0;k<=10;k++)clearance=Math.min(clearance,
            fk.pos.shinL.clone().lerp(fk.pos.footL,j/10).distanceTo(fk.pos.shinR.clone().lerp(fk.pos.footR,k/10)));
          expect(clearance,`${technique}/${x}/${y} t=${b.t}`).toBeGreaterThan(.09);
          for(const name of ['footL','footR','shinL','shinR','hips','chest','head'] as const)expect(fk.pos[name].distanceTo(previous.pos[name]),`${name} t=${b.t}`).toBeLessThan(.12);
        }
      }
  });
});
