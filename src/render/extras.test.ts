import { Color, Mesh, Scene, Vector2, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CLUBS } from '../core/roster';
import { AMBIENCE_ORDER } from './ambience';
import { Extras } from './extras';
import { GRADES, Post } from './post';
import { QUALITY } from './quality';

const meshes = (s: Scene): BufferGeometry[] => { const o: BufferGeometry[] = []; s.traverse((m) => { if (m instanceof Mesh && (m.geometry as BufferGeometry).getAttribute('cheer')) o.push(m.geometry as BufferGeometry); }); return o; };
const triangles = (g: BufferGeometry): number => (g.index?.count ?? g.getAttribute('position').count) / 3;

describe('people around the play', () => {
  const scene = new Scene(), far = new Scene(), e = new Extras(scene, far, 0.5, 8, false); e.dress(CLUBS[0]!.outfield, CLUBS[1]!.outfield);
  it('are light enough for old phones, stand on the ground and stay out of the way', () => {
    const near = meshes(scene), behind = meshes(far); expect(near.length).toBe(2); expect(behind.length).toBe(1);
    expect([...near, ...behind].reduce((n, g) => n + triangles(g), 0)).toBeLessThan(70000);
    for (const g of [...near, ...behind]) { g.computeBoundingBox(); const b = g.boundingBox!; expect(b.min.y).toBeGreaterThan(-0.12); expect(b.max.y).toBeLessThan(2.2); for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true); }
    // Nobody between the taker and the goal: the officials keep more than six metres from the middle.
    for (const g of near) { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getZ(i) < 40) expect(Math.abs(p.getX(i))).toBeGreaterThan(6); }
  });
  it('wear the colours of the two clubs', () => {
    const line = meshes(scene).find((g) => { g.computeBoundingBox(); return g.boundingBox!.min.z > 40; })!, col = line.getAttribute('color'), info = line.getAttribute('info');
    for (const team of [0, 1]) {
      const c = new Color(CLUBS[team]!.outfield.shirt), shirt = new Vector3(c.r, c.g, c.b).normalize(), v = new Vector3(); let all = 0, worn = 0;
      for (let i = 0; i < col.count; i++) if (info.getX(i) === team) { all++; if (v.fromBufferAttribute(col, i).normalize().dot(shirt) > 0.995) worn++; }
      expect(all).toBeGreaterThan(9 * 100); expect(worn / all, `team ${team}`).toBeGreaterThan(0.12);
    }
  });
  it('can be taken down again', () => { expect(() => { e.setAmbience('rain'); e.cheer('taker'); e.update(0.1); e.cheer(null); e.dispose(); }).not.toThrow(); });
});

describe('film', () => {
  it('has a look for every sky, and only the low tier goes without', () => {
    for (const n of AMBIENCE_ORDER) for (const v of Object.values(GRADES[n]).flat(3)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    expect(QUALITY.low.glow).toBe(0); expect(QUALITY.medium.glow).toBeGreaterThan(0); expect(QUALITY.high.glow).toBeGreaterThanOrEqual(QUALITY.medium.glow);
  });
  it('follows the size of the window down to a sliver', () => { const p = new Post(4, 0); for (const [w, h] of [[1920, 1080], [390, 844], [3, 2]] as const) { p.resize(w, h); expect(new Vector2(p.target.width, p.target.height).toArray()).toEqual([w, h]); } p.dispose(); });
});
