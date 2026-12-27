import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BONES } from '../../core/rig';
import type { BoneName } from '../../core/types';

export type Mat = 'matte' | 'metal' | 'glow' | 'fur';
export type V3 = readonly [number, number, number];
export interface Put { at?: V3; turn?: V3; scale?: V3 | number; mat?: Mat; /** 0 = rigid, 1 = trails like a shirt hem, 2 = like a cape */ loose?: number | ((p: Vector3) => number); /** second bone and how much of it, by position */ also?: readonly [BoneName, (p: Vector3) => number]; /** second colour and where it shows */ to?: readonly [string, (p: Vector3) => number] }

const INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<BoneName, number>;
const noise = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Collects costume parts, given in the coordinates of the standing body (metres, arms out, facing +z), and welds them to bones. */
export class Forge {
  private readonly bins: Record<Mat, BufferGeometry[]> = { matte: [], metal: [], glow: [], fur: [] };
  /** what the rest of the costume tells the hair: something sits on the crown, something hangs down the back */
  hatted = false; caped = false;
  constructor(readonly fine: boolean) {}
  /** segments: fewer on weak devices */
  n(k: number): number { return Math.max(5, Math.round(this.fine ? k : k * 0.55)); }

  add(bone: BoneName, geo: BufferGeometry, color: string, o: Put = {}): void {
    const g = geo.index ? geo.toNonIndexed() : geo, s = o.scale ?? 1, mat = o.mat ?? 'matte';
    g.applyMatrix4(new Matrix4().compose(new Vector3(...(o.at ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(o.turn ?? [0, 0, 0]))), typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s)));
    const p = g.getAttribute('position'), n = p.count, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), lo = new Float32Array(n), v = new Vector3(), a = new Color(color), b = o.to ? new Color(o.to[0]) : a, c = new Color();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i);
      c.copy(a); if (o.to) c.lerp(b, Math.min(1, Math.max(0, o.to[1](v))));
      if (mat === 'fur') c.multiplyScalar(0.8 + 0.34 * noise(Math.round(v.x * 160), Math.round(v.y * 70), Math.round(v.z * 160)));
      col.set([c.r, c.g, c.b], i * 3); lo[i] = typeof o.loose === 'function' ? o.loose(v) : o.loose ?? 0;
      const w = o.also ? Math.min(1, Math.max(0, o.also[1](v))) : 0;
      si[i * 4] = INDEX[bone]; sw[i * 4] = 1 - w; if (o.also) { si[i * 4 + 1] = INDEX[o.also[0]]; sw[i * 4 + 1] = w; }
    }
    const out = new BufferGeometry();
    out.setAttribute('position', p); out.setAttribute('normal', g.getAttribute('normal') ?? new BufferAttribute(new Float32Array(n * 3), 3));
    out.setAttribute('color', new BufferAttribute(col, 3)); out.setAttribute('skinIndex', new BufferAttribute(si, 4)); out.setAttribute('skinWeight', new BufferAttribute(sw, 4)); out.setAttribute('loose', new BufferAttribute(lo, 1));
    this.bins[mat].push(out);
  }
  /** The same part on both sides of the body; `bone` may end in L. */
  pair(bone: BoneName, make: () => BufferGeometry, color: string, o: Put & { at: V3 }): void {
    const [x, y, z] = o.at, [a, b, c] = o.turn ?? [0, 0, 0];
    this.add(bone, make(), color, o);
    this.add((bone.endsWith('L') ? bone.slice(0, -1) + 'R' : bone) as BoneName, make(), color, { ...o, at: [-x, y, z], turn: [a, -b, -c] });
  }
  /** Builds something elsewhere and hangs the whole of it on another bone, moved, turned about `pivot` and scaled. */
  graft(make: (f: Forge) => void, bone: BoneName, o: { at: V3; turn: V3; scale: number; pivot: V3 }): void {
    const f = new Forge(this.fine); make(f);
    const [x, y, z] = o.pivot, m = new Matrix4().makeTranslation(x + o.at[0], y + o.at[1], z + o.at[2]).multiply(new Matrix4().makeRotationFromEuler(new Euler(...o.turn))).multiply(new Matrix4().makeScale(o.scale, o.scale, o.scale)).multiply(new Matrix4().makeTranslation(-x, -y, -z));
    for (const [mat, g] of f.build()) { g.applyMatrix4(m); const si = g.getAttribute('skinIndex') as BufferAttribute; for (let i = 0; i < si.count; i++) si.setX(i, INDEX[bone]); this.bins[mat].push(g); }
  }
  /** One geometry per material. */
  build(): [Mat, BufferGeometry][] {
    return (Object.entries(this.bins) as [Mat, BufferGeometry[]][]).filter(([, l]) => l.length).map(([m, l]) => { const g = mergeGeometries(l); l.forEach((x) => x.dispose()); return [m, g]; });
  }

  // ---- shapes
  ball(r: number, k = 20): BufferGeometry { return new SphereGeometry(r, this.n(k), this.n(k * 0.7)); }
  /** upper part of a ball: 0.5 = half */
  dome(r: number, part = 0.5, k = 26): BufferGeometry { return new SphereGeometry(r, this.n(k), this.n(k * 0.5), 0, Math.PI * 2, 0, Math.PI * part); }
  cone(r: number, h: number, k = 14): BufferGeometry { return new ConeGeometry(r, h, this.n(k)); }
  tube(top: number, bottom: number, h: number, k = 18, open = false): BufferGeometry { return new CylinderGeometry(top, bottom, h, this.n(k), 1, open); }
  ring(r: number, t: number, k = 30, arc = Math.PI * 2): BufferGeometry { return new TorusGeometry(r, t, this.n(8), this.n(k), arc); }
  box(w: number, h: number, d: number): BufferGeometry { return new BoxGeometry(w, h, d); }
  /** faceted lump of rock */
  rock(r: number, seed: number, detail = 1): BufferGeometry {
    const g = new IcosahedronGeometry(r, detail), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.84 + 0.3 * noise(Math.round(x * 900) + seed, Math.round(y * 900), Math.round(z * 900)); p.setXYZ(i, x * k, y * k, z * k); }
    g.computeVertexNormals(); return g;
  }
  /** profile of [radius, height] turned around the vertical axis */
  turned(profile: readonly (readonly [number, number])[], k = 28): BufferGeometry {
    const p = profile.map(([x, y]) => new Vector2(x, y)); if (p[0]!.y > p[p.length - 1]!.y) p.reverse(); // from the bottom up, or the faces look inwards
    return new LatheGeometry(p, this.n(k));
  }
  /** flat outline with thickness */
  plate(points: readonly (readonly [number, number])[], depth = 0.006, bevel = 0.002): BufferGeometry {
    const s = new Shape(points.map(([x, y]) => new Vector2(x, y))), g = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -depth / 2); return g;
  }
  /** tapered tube through points: horns, tails, tentacles, arms */
  horn(points: readonly V3[], radii: readonly number[], k = 10, steps = 14): BufferGeometry {
    const seg = this.n(k), st = this.n(steps), pts = points.map((p) => new Vector3(...p)), pos: number[] = [], idx: number[] = [], N = pts.length - 1;
    const at = (u: number) => { const f = Math.min(N - 1e-6, u * N), i = Math.floor(f), t = f - i, p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(N, i + 2)]!, q = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); return new Vector3(q(p0.x, p1.x, p2.x, p3.x), q(p0.y, p1.y, p2.y, p3.y), q(p0.z, p1.z, p2.z, p3.z)); };
    const rad = (u: number) => { const f = Math.min(N - 1e-6, u * N), i = Math.floor(f); return radii[i]! + (radii[i + 1]! - radii[i]!) * (f - i); };
    let side = new Vector3(1, 0, 0); const dir = at(0.01).sub(at(0)).normalize(); if (Math.abs(dir.x) > 0.8) side = new Vector3(0, 0, 1);
    for (let j = 0; j <= st; j++) {
      const u = j / st, c = at(u), d = at(Math.min(1, u + 0.02)).sub(at(Math.max(0, u - 0.02))).normalize(); side.addScaledVector(d, -side.dot(d)).normalize(); const up = new Vector3().crossVectors(d, side), r = Math.max(0.0004, rad(u));
      for (let i = 0; i < seg; i++) { const a = (i / seg) * 2 * Math.PI, p = c.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r); pos.push(p.x, p.y, p.z); }
    }
    for (let j = 0; j < st; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    const last = pos.length / 3, e = at(1); pos.push(e.x, e.y, e.z); for (let i = 0; i < seg; i++) idx.push(st * seg + i, st * seg + ((i + 1) % seg), last);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /** cloth between two curves, seen from both sides */
  sheet(rows: number, cols: number, f: (u: number, v: number) => V3): BufferGeometry {
    const R = this.n(rows), C = this.n(cols), pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) pos.push(...f(c / C, r / R));
    const m = (R + 1) * (C + 1); pos.push(...pos);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = r * (C + 1) + c, b = a + 1, d = a + C + 1, e = d + 1; idx.push(a, d, b, b, d, e, m + a, m + b, m + d, m + b, m + e, m + d); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
}
/** centre of the head and its half sizes */
export const HEAD = { x: 0, y: 1.718, z: 0.008 };
export const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
