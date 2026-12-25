import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KeeperMotion } from '../core/motion/keeperMotion';
import { ShooterMotion } from '../core/motion/shooterMotion';
import { Fk } from '../core/pose';
import { BONES } from '../core/rig';
import { SHOOTERS } from '../core/roster';
import type { Foot } from '../core/types';
import { blurRadius, standsDistance } from './backdrop';
import { buildBody } from './body';
import { keeperShot, shooterShot, type Shot } from './cameras';
import { AdaptiveResolution, detectTier, isWebKit } from './quality';

const ASPECTS = [16 / 9, 19.5 / 9, 4 / 3, 9 / 19.5];
const camera = (s: Shot, aspect: number) => { const c = new PerspectiveCamera(s.fov, aspect, 0.1, 200); c.position.set(s.pos.x, s.pos.y, s.pos.z); c.lookAt(s.look.x, s.look.y, s.look.z); c.updateMatrixWorld(true); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); return c; };
const spot = { x: 0, y: 0.11, z: 11 };

describe('cameras', () => {
  it('shooter view keeps the ball and the whole goal on screen until the kick is over', () => {
    for (const a of ASPECTS) for (const foot of ['right', 'left'] as const) {
      const goal = [[-3.72, 0, 0], [3.72, 0, 0], [-3.72, 2.5, 0], [3.72, 2.5, 0]] as const;
      for (const t of [-2, -1.2, -0.8, -0.5, -0.1, 0, 0.25, 0.6]) for (const x of [-3, 0, 3]) {
        const c = camera(shooterShot(foot, t, t > 0 ? { x, y: 1, z: 11 - t * 18 } : spot, a), a);
        for (const p of [...goal, ...(t < 0 ? [[0, 0, 11]] as const : [])]) { const v = new Vector3(...p).project(c); expect(Math.abs(v.x), `${a} ${t} ${p}`).toBeLessThan(1); expect(Math.abs(v.y), `${a} ${t} ${p}`).toBeLessThan(1); }
      }
      // Upright, goal and ball lie far enough apart for a finger, and the taker never covers the goal line from above.
      if (a < 1) { const c = camera(shooterShot(foot, -0.5, spot, a), a), y = (v: readonly [number, number, number]) => new Vector3(...v).project(c).y / 2; expect(y([0, 1.2, 0]) - y([0, 0.11, 11])).toBeGreaterThan(0.25); expect(y([0, 0.11, 11])).toBeGreaterThan(-0.36); expect(y([0, 1.9, 13])).toBeLessThan(y([0, 0, 0])); }
    }
  });
  it('before the run-up the taker, the ball and the whole goal are in the picture, for every foot and run-up', () => {
    for (const a of ASPECTS) for (const taker of [{ x: -1.9, y: 0.9, z: 14.6 }, { x: 1.9, y: 0.9, z: 14.6 }, { x: -1.2, y: 0.9, z: 13.2 }, { x: 2.4, y: 0.9, z: 16 }]) {
      const c = camera(shooterShot(taker.x < 0 ? 'right' : 'left', -3, spot, a, 1, taker), a);
      for (const p of [[-3.72, 0, 0], [3.72, 2.5, 0], [0, 0.11, 11], [taker.x, 1.8, taker.z], [taker.x, 0.1, taker.z]] as const) { const v = new Vector3(...p).project(c); expect(Math.abs(v.x), `${a} ${p}`).toBeLessThan(1); expect(Math.abs(v.y), `${a} ${p}`).toBeLessThan(1); }
    }
  });
  it('the waiting keeper sees both the taker and the ball', () => {
    for (const a of ASPECTS) for (const x of [-1.9, 1.9, 2.4]) { const c = camera(keeperShot(-2.4, null, { x, y: 0.9, z: 14.6 }, { x: 0, y: 0.75, z: 0.2 }, spot, a), a); for (const p of [[x, 1, 14.6], [0, 0.11, 11]] as const) expect(Math.abs(new Vector3(...p).project(c).x), `${a} ${p}`).toBeLessThan(1); }
  });
  it('the shooter never hides the keeper while it matters', () => {
    for (const foot of ['right', 'left'] as Foot[]) {
      const m = new ShooterMotion({ foot, duration: 2.1, angle: 0.5, stutters: [], bounce: 0.45, tell: 1, tellLead: 0.44, deception: { fakeX: 0, gaze: 0, shoulders: 0 } }), k = new KeeperMotion(), fs = new Fk(), fk = new Fk();
      k.step(1 / 120, -1, null); fk.update(k.pose);
      while (m.t < 0) {
        m.step(1 / 120, { aim: { x: 0, y: 1 }, power: 0.8, technique: 'inside' }); if (m.t < -0.8) continue;
        const c = camera(shooterShot(foot, m.t, spot, 16 / 9), 16 / 9), to = (v: Vector3) => v.clone().project(c); fs.update(m.pose);
        const torso = (['chest', 'hips', 'head'] as const).map((b) => to(fs.pos[b])), wide = Math.abs(to(new Vector3(0.24, 1, 11.4)).x - to(new Vector3(0, 1, 11.4)).x);
        for (const b of ['hips', 'chest', 'footL', 'footR', 'head'] as const) { const p = to(fk.pos[b]); for (const s of torso) expect(Math.abs(p.x - s.x), `${foot} ${b} ${m.t.toFixed(2)}`).toBeGreaterThan(wide); }
      }
    }
  });
  it('keeper view shows the shooter large, then the whole dive', () => {
    for (const a of ASPECTS) {
      const s = { x: -0.2, y: 0.9, z: 11.3 }, read = keeperShot(-0.2, null, s, { x: 0, y: 0.75, z: 0.2 }, spot, a), c = camera(read, a);
      const tall = Math.abs(new Vector3(0, 1.83, 11.3).project(c).y - new Vector3(0, 0, 11.3).project(c).y) / 2;
      expect(read.body).toBe(0); expect(tall).toBeGreaterThan(a > 1 ? 0.45 : 0.24);
      const late = keeperShot(0.6, 0.05, s, { x: 1.8, y: 0.6, z: 0.3 }, { x: 2.5, y: 0.5, z: 0 }, a), body = new Vector3(1.8, 0.6, 0.3).project(camera(late, a));
      expect(late.body).toBe(1); expect(Math.abs(body.x)).toBeLessThan(1);
    }
  });
});

describe('player mesh', () => {
  const spec = (detail: 'high' | 'low', keeper: boolean, i = 0) => ({ look: SHOOTERS[i]!.look, keeper, detail });
  it('is valid, light enough for phones and human sized', () => {
    for (const d of ['high', 'low'] as const) for (let i = 0; i < 6; i++) {
      const g = buildBody(spec(d, i % 2 === 0, i)); g.computeBoundingBox(); const b = g.boundingBox!;
      expect(b.max.y).toBeGreaterThan(1.82); expect(b.max.y).toBeLessThan(1.89); expect(b.min.y).toBeGreaterThan(-0.02); expect(b.max.x).toBeCloseTo(-b.min.x, 2);
      expect(g.index!.count / 3).toBeLessThan(d === 'high' ? 22000 : 6500);
      const w = g.getAttribute('skinWeight'); for (let v = 0; v < w.count; v += 7) expect(w.getX(v) + w.getY(v) + w.getZ(v) + w.getW(v)).toBeCloseTo(1, 3);
      for (const x of g.getAttribute('position').array) expect(Number.isFinite(x)).toBe(true);
      g.dispose();
    }
  });
  it('surfaces face outwards', () => {
    const g = buildBody(spec('high', false)), p = g.getAttribute('position'), n = g.getAttribute('normal'); let good = 0, all = 0;
    const axis = (x: number, y: number) => (y < 0.8 ? new Vector3(Math.sign(x) * 0.1, y, 0) : Math.abs(x) > 0.24 ? new Vector3(x, 1.42, 0) : new Vector3(0, y, 0));
    for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i); if (v.y < 0.15 || v.y > 1.5) continue; all++; if (v.clone().sub(axis(v.x, v.y)).dot(new Vector3().fromBufferAttribute(n, i)) > 0) good++; }
    expect(good / all).toBeGreaterThan(0.93);
  });
  it('knees and elbows keep their volume when bent', () => {
    const g = buildBody(spec('high', false)), p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const m = new ShooterMotion({ foot: 'right', duration: 2, angle: 0.5, stutters: [], bounce: 0.4, tell: 1, tellLead: 0.45, deception: { fakeX: 0, gaze: 0, shoulders: 0 } }); while (m.t < -0.15) m.step(1 / 120, { aim: { x: 2, y: 1 }, power: 0.8, technique: 'inside' });
    const fk = new Fk().update(m.pose), rest = new Map<string, Vector3>(), mats = BONES.map((b) => { const r = new Vector3(...b.offset); if (b.parent) r.add(rest.get(b.parent)!); else r.set(0, 0.95, 0); rest.set(b.name, r); return new Matrix4().compose(fk.pos[b.name], fk.rot[b.name], new Vector3(1, 1, 1)).multiply(new Matrix4().makeTranslation(-r.x, -r.y, -r.z)); });
    const knee = fk.pos.shinR; let far = 0;
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i); if (v.x > 0 || Math.abs(v.y - 0.49) > 0.015) continue;
      const o = new Vector3(); for (let k = 0; k < 4; k++) if (sw.getComponent(i, k)) o.addScaledVector(v.clone().applyMatrix4(mats[si.getComponent(i, k)]!), sw.getComponent(i, k));
      far = Math.max(far, o.distanceTo(knee));
    }
    expect(far).toBeGreaterThan(0.04); expect(far).toBeLessThan(0.09);
  });
});

describe('lens', () => {
  it('blurs the stands and never blows up', () => {
    expect(standsDistance({ x: 1, z: 22 }, 0, -1)).toBeCloseTo(35); expect(standsDistance({ x: 0, z: 1 }, 0, 1)).toBeCloseTo(112); expect(standsDistance({ x: 0, z: 10 }, 1, 0)).toBeCloseTo(41);
    expect(blurRadius(22, 22, 15)).toBe(0); expect(blurRadius(35, 22, 15)).toBeGreaterThan(0.002);
    for (const d of [4, 40, 200]) for (const f of [1, 11, 22]) for (const v of [10, 68]) expect(blurRadius(d, f, v)).toBeLessThanOrEqual(0.022);
  });
});

describe('quality', () => {
  it('picks a tier for typical devices', () => {
    expect(detectTier({ cores: 10, memory: 8, mobile: false, gpu: 'Apple M2' })).toBe('high'); expect(detectTier({ cores: 6, memory: 8, mobile: true, gpu: 'Apple GPU' })).toBe('medium');
    expect(detectTier({ cores: 8, memory: 4, mobile: true, gpu: 'Mali-G52' })).toBe('low'); expect(detectTier({ cores: 16, memory: 8, mobile: false, gpu: 'SwiftShader' })).toBe('low');
  });
  it('recognises WebKit, which needs the simple shadow filter', () => {
    expect(isWebKit('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')).toBe(true);
    expect(isWebKit('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe(false);
    expect(isWebKit('Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/133.0 Mobile Safari/537.36')).toBe(false);
  });
  it('drops resolution when slow, recovers slowly, ignores tab switches', () => {
    const a = new AdaptiveResolution(); for (let i = 0; i < 200; i++) a.sample(1 / 30); expect(a.scale).toBeLessThan(0.8); const low = a.scale;
    a.sample(5); expect(a.scale).toBe(low); for (let i = 0; i < 1500; i++) a.sample(1 / 60); expect(a.scale).toBeGreaterThan(low);
    for (let i = 0; i < 4000; i++) a.sample(1 / 15); expect(a.scale).toBeGreaterThanOrEqual(0.5);
  });
});
