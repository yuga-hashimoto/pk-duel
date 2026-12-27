import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DT, PLANT_T, SPOT_Z } from '../constants';
import { Fk } from '../pose';
import { BONES } from '../rig';
import type { BoneName, Foot, Technique, Vec2 } from '../types';
import { RUN_UPS, RUN_UP_ORDER, TECHNIQUE_ORDER } from '../kick';
import { KeeperMotion, STANCES, type StanceName } from './keeperMotion';
import { ShooterMotion, type Deception } from './shooterMotion';

const honest: Deception = { fakeX: 0, gaze: 0, shoulders: 0 };
const make = (foot: Foot = 'right', deception = honest, extra = {}) =>
  new ShooterMotion({ foot, duration: 2.1, angle: 0.5, stutters: [], bounce: 0.5, tell: 1, tellLead: 0.45, deception, ...extra });
const fk = new Fk();
const snap = (pose: ShooterMotion['pose']) => { fk.update(pose); return new Map(BONES.map((b) => [b.name, fk.pos[b.name].clone()])); };

function run(m: ShooterMotion, aim: Vec2, to: number, each?: (joints: Map<BoneName, Vector3>) => void, technique: Technique = 'inside') {
  while (m.t < to - 1e-6) { m.step(DT, { aim, power: 0.8, technique }); each?.(snap(m.pose)); }
}
const AIMS: Vec2[] = [{ x: 3, y: 0.3 }, { x: -3, y: 0.3 }, { x: 3, y: 2.1 }, { x: -3, y: 2.1 }, { x: 0, y: 1 }];

describe('shooter body', () => {
  it('meets the ball with the kicking foot at contact, both feet, every aim', () => {
    for (const foot of ['right', 'left'] as const) for (const aim of AIMS) for (const tech of TECHNIQUE_ORDER) {
      const m = make(foot); run(m, aim, 0, undefined, tech); fk.update(m.pose);
      const s = foot === 'right' ? 'R' : 'L';
      let near = 9;
      for (let i = 0; i <= 10; i++) near = Math.min(near, fk.point(`foot${s}`, 0, -0.03, -0.04 + i * 0.022, new Vector3()).distanceTo(new Vector3(0, 0.11, SPOT_Z)));
      expect(near).toBeLessThan(0.2); // ball radius + half a boot
      expect(near).toBeGreaterThan(0.09);
    }
  });
  it('keeps the plant foot nailed to the ground from landing to contact', () => {
    const m = make(); run(m, AIMS[0]!, PLANT_T + 0.01);
    const at = snap(m.pose).get('toeL')!;
    run(m, AIMS[0]!, 0.05, (j) => expect(j.get('toeL')!.distanceTo(at)).toBeLessThan(0.012));
  });
  it('moves without pops and never sinks into the grass', () => {
    for (const foot of ['right', 'left'] as const) for (const run_ of RUN_UP_ORDER) for (const tech of TECHNIQUE_ORDER) {
      const m = make(foot, honest, { ...RUN_UPS[run_], holdBack: 0.34, angle: 0.2 + TECHNIQUE_ORDER.indexOf(tech) * 0.1 }); let last = snap(m.pose);
      let maxJump=-Infinity,minY=Infinity,maxAt='',minAt='';
      run(m, AIMS[3]!, 1.4, (j) => {
        for (const [n, p] of j) {
          const jump=p.distanceTo(last.get(n)!);
          if(!Number.isFinite(jump)||!Number.isFinite(p.y))throw Error(`Non-finite joint ${n} at ${m.t.toFixed(3)} ${foot} ${run_} ${tech}`);
          if(jump>maxJump){maxJump=jump;maxAt=`${n} at ${m.t.toFixed(3)} ${foot} ${run_} ${tech}`;}
          if(p.y<minY){minY=p.y;minAt=`${n} at ${m.t.toFixed(3)} ${foot} ${run_} ${tech}`;}
        }
        last = j;
      }, tech);
      expect(maxJump,maxAt).toBeLessThan(0.2);expect(minY,minAt).toBeGreaterThan(-0.02);
    }
  });
  it('late tells are true whatever the deception', () => {
    for (const foot of ['right', 'left'] as const) for (const x of [-2.8, 2.8]) {
      const m = make(foot, { fakeX: -x, gaze: 1, shoulders: 1 }, { tell: 0.84, tellLead: 0.47 });
      let lied = false;
      while (m.t < 0) {
        m.step(DT, { aim: { x, y: 0.5 }, power: 0.7, technique: 'inside' });
        if (Math.sign(m.cues.gazeYaw) === -Math.sign(x) && m.t < -0.3) lied = true;
        expect(m.cues.hipYaw * Math.sign(x)).toBeGreaterThanOrEqual(-1e-6); // hips never point the wrong way, not even early
        if (m.t > -0.2) { expect(m.cues.hipYaw * Math.sign(x)).toBeGreaterThan(0.15); expect(m.cues.plantFootYaw * Math.sign(x)).toBeGreaterThan(0.15); }
      }
      expect(lied).toBe(true);
    }
  });
  it('shows the side on the actual skeleton: hips and plant foot turn visibly', () => {
    const yaw = (b: BoneName, x: number) => { const m = make(); run(m, { x, y: 0.5 }, -0.1); fk.update(m.pose); const f = new Vector3(0, 0, 1).applyQuaternion(fk.rot[b]); return (Math.atan2(f.x, -f.z) * 180) / Math.PI; };
    expect(yaw('footL', 3) - yaw('footL', -3)).toBeGreaterThan(35);
    expect(yaw('hips', 3) - yaw('hips', -3)).toBeGreaterThan(30);
  });
  it('leans back for high balls and over the ball for low ones', () => {
    const lean = (y: number) => { const m = make(); run(m, { x: 2, y }, -0.08); fk.update(m.pose); return -new Vector3(0, 1, 0).applyQuaternion(fk.rot.chest).z; };
    expect(lean(0.3) - lean(2.1)).toBeGreaterThan(0.15);
  });
});

const dive = (x: number, y: number, load = 0.2, arrive?: number, body = {}) => { const k = new KeeperMotion(body); let t = -1; k.step(DT, t, null); k.commit({ x, y }, { load, tell: 1, ...(arrive === undefined ? {} : { arrive }) }); return { k, step: () => { t += DT; k.step(DT, t, null); return t + 1; } }; };

describe('keeper body', () => {
  it('reaches the corners in human time', () => {
    for (const [x, y, lo, hi] of [[3.3, 0.35, 0.5, 0.72], [-3.3, 0.35, 0.5, 0.72], [3.1, 2.05, 0.5, 0.78], [1.5, 0.8, 0.3, 0.5]] as const) {
      const { k, step } = dive(x, y, 0.16); let at = 9;
      for (let i = 0; i < 120; i++) {
        const t = step(); fk.update(k.pose);
        for (const s of ['L', 'R'] as const) if (at === 9 && fk.point(`hand${s}`, s === 'L' ? 0.09 : -0.09, 0, 0, new Vector3()).distanceTo(new Vector3(x, y, 0.44)) < 0.2) at = t;
      }
      expect(at, `${x},${y}`).toBeGreaterThan(lo - 0.08); expect(at, `${x},${y}`).toBeLessThan(hi);
    }
  });
  it('moves without pops and stays above the ground', () => {
    for (const [x, y] of [[3.3, 0.3], [-3, 2.1], [1.2, 1], [0.1, 2.2], [0, 0.4], [-0.9, 0.3]] as const) for (const name of Object.keys(STANCES) as StanceName[]) for (const scale of [0.96, 1.1]) {
      const { k, step } = dive(x, y, 0.2, undefined, { stance: STANCES[name], scale, offset: name === 'gunslinger' ? 0.5 : 0 }); let last = snap(k.pose);
      // Evaluate every joint/frame, but avoid allocating two assertion objects
      // and formatted messages for every successful sample. The worst values
      // preserve the exact original strict bounds and the failing pose context.
      let maxJump=-Infinity,minY=Infinity,maxAt='',minAt='';
      for (let i = 0; i < 400; i++) {
        const t = step(), j = snap(k.pose);
        for (const [n, p] of j) {
          const jump=p.distanceTo(last.get(n)!);
          if(!Number.isFinite(jump)||!Number.isFinite(p.y))throw Error(`Non-finite joint ${n} ${t.toFixed(3)} (${x},${y}) ${name}`);
          if(jump>maxJump){maxJump=jump;maxAt=`${n} ${t.toFixed(3)} (${x},${y}) ${name}`;}
          if(p.y<minY){minY=p.y;minAt=`${n} ${t.toFixed(3)} (${x},${y}) ${name}`;}
        }
        last = j;
      }
      expect(maxJump,maxAt).toBeLessThan(0.17);expect(minY,minAt).toBeGreaterThan(-0.02);
    }
  });
  it('always loads visibly before leaving the ground', () => {
    const { k, step } = dive(-3, 1, 0.19);
    let t = 0; while (t < 0.1) t = step();
    expect(k.phase).toBe('load'); expect(k.cues.pushLegLoad).toBeGreaterThan(0.6); expect(k.cues.weightShift).toBeLessThan(-0.5);
    fk.update(k.pose); expect(fk.pos.hips.y).toBeLessThan(0.7); expect(fk.pos.hips.x).toBeLessThan(-0.12);
  });
  it('feints never load the leg, turn the foot or drop the hips, and they return', () => {
    for (const kind of ['lean', 'step', 'arms', 'bounce'] as const) {
      const k = new KeeperMotion(); let t = -2; k.step(DT, t, null); k.feint(kind, 1, 1); let shoulders = 0;
      for (let i = 0; i < 90; i++) {
        t += DT; k.step(DT, t, null); fk.update(k.pose);
        expect(k.cues.pushLegLoad).toBe(0); expect(k.cues.footTurn).toBe(0); expect(fk.pos.hips.y).toBeGreaterThan(0.72);
        shoulders = Math.max(shoulders, k.cues.shoulderLean + k.cues.armSpread);
      }
      expect(shoulders).toBeGreaterThan(0.3); expect(Math.abs(k.cues.shoulderLean)).toBeLessThan(0.05);
    }
  });
  it('uses one hand for the corners, two hands nearer the body and the legs in the middle', () => {
    expect([dive(3.2, 0.4), dive(2, 0.8), dive(0.3, 0.3), dive(0, 1.2)].map((d) => d.k.dive!.kind)).toEqual(['stretch', 'dive', 'spread', 'block']);
    const { k, step } = dive(0, 0.3); while (step() < 0.5); fk.update(k.pose);
    expect(fk.pos.footL.x - fk.pos.footR.x).toBeGreaterThan(1.45); expect(fk.pos.hips.y).toBeLessThan(0.5);
  });
  it('taller bodies are taller and still meet the ball where they aimed', () => {
    for (const scale of [0.95, 1.1]) {
      const { k, step } = dive(2.2, 1, 0.2, undefined, { scale }); fk.update(k.pose); const feet = fk.pos.footL.y; let near = 9;
      expect(feet).toBeLessThan(0.16);
      for (let i = 0; i < 100; i++) { step(); fk.update(k.pose); near = Math.min(near, fk.point('handL', 0.09, 0, 0, new Vector3()).distanceTo(new Vector3(2.2, 1, 0.44))); }
      expect(near).toBeLessThan(0.16);
    }
  });
  it('cannot take a dive back', () => {
    const { k, step } = dive(3, 1); step(); k.commit({ x: -3, y: 1 }, { load: 0.2, tell: 1 }); step();
    expect(k.dive!.target.x).toBe(3);
  });
});
