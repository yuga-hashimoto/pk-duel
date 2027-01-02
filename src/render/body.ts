import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { BONES } from '../core/rig';
import type { Look } from '../core/roster';
import type { BoneName } from '../core/types';
import { REGION, SIZE, type Region } from './atlas';
import { SOLID } from './hair';
import { azimuthOf, beardMask, beardStyleOf, columnOf, EYE, faceOf, hairLift, hairMask, HEAD_H, HEAD_Y0, jawWeight, MOUTH, NECK, NEUTRAL, skull, type Face } from './face';

const INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<BoneName, number>;
type W = readonly (readonly [BoneName, number])[];
interface Vert { p: Vector3; u: number; v: number; w: W; /** 0..1 light that reaches this spot (painted-in ambient shadow) */ ao?: number; /** 0..1 how freely the cloth swings */ loose?: number;
  /** radians this point of an eyelid turns when the eye shuts, and how far it follows the jaw */ lid?: number; jaw?: number;
  /** colour on top of the texture, may be brighter than 1 */ tint?: readonly [number, number, number] }

const WHITE = [1, 1, 1] as const;
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const blend = (a: BoneName, b: BoneName, t: number): W => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);

/** Collects lofted parts into one skinned geometry. */
class Mesher {
  private pos: number[] = []; private uv: number[] = []; private si: number[] = []; private sw: number[] = []; private idx: number[] = []; private ao: number[] = []; private loose: number[] = []; private face: number[] = [];
  private readonly parts: [number, number][] = [];

  /** Rows of equally long vertex rings; `flip` for parts whose rings run the other way round; `join`: goes on seamlessly from the part before. */
  loft(region: Region, rows: Vert[][], flip = false, capEnd = false, capStart = false, join = false): void {
    const base = this.pos.length / 3, n = rows[0]!.length, [rx, ry, rw, rh] = REGION[region];
    const push = (v: Vert) => {
      this.pos.push(v.p.x, v.p.y, v.p.z); const o = v.ao ?? 1, [tr, tg, tb] = v.tint ?? WHITE; this.ao.push(o * tr, o * (0.985 + 0.015 * o) * tg, o * tb); this.loose.push(v.loose ?? 0); this.face.push(v.lid ?? 0, v.jaw ?? 0);
      const pad = 2;
      this.uv.push((rx + pad + v.u * (rw - 2 * pad)) / SIZE, 1 - (ry + pad + v.v * (rh - 2 * pad)) / SIZE);
      for (let k = 0; k < 4; k++) { this.si.push(v.w[k] ? INDEX[v.w[k]![0]] : 0); this.sw.push(v.w[k]?.[1] ?? 0); }
    };
    for (const r of rows) for (const v of r) push(v);
    const tri = (a: number, b: number, c: number) => (flip ? this.idx.push(a, c, b) : this.idx.push(a, b, c));
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n - 1; i++) {
      const a = base + r * n + i, b = a + 1, c = a + n, d = c + 1;
      tri(a, c, b); tri(b, c, d);
    }
    const cap = (row: Vert[], start: number, inv: boolean) => {
      const c = new Vector3(); for (const v of row) c.add(v.p); c.divideScalar(row.length);
      const at = this.pos.length / 3; push({ ...row[0]!, p: c, u: row[0]!.u, v: row[0]!.v });
      for (let i = 0; i < n - 1; i++) if (inv) tri(at, start + i + 1, start + i); else tri(at, start + i, start + i + 1);
    };
    if (capEnd) cap(rows[rows.length - 1]!, base + (rows.length - 1) * n, true);
    if (capStart) cap(rows[0]!, base, false);
    if (join) this.parts[this.parts.length - 1]![1] = this.pos.length / 3; else this.parts.push([base, this.pos.length / 3]);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.sw), 4));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.ao), 3)); g.setAttribute('loose', new BufferAttribute(new Float32Array(this.loose), 1)); g.setAttribute('face', new BufferAttribute(new Float32Array(this.face), 2));
    g.setIndex(this.idx); g.computeVertexNormals();
    // Texture seams duplicate vertices; share their normals so no line shows.
    const nrm = g.getAttribute('normal') as BufferAttribute;
    for (const [a, b] of this.parts) {
      const seen = new Map<string, number[]>();
      for (let i = a; i < b; i++) { const k = [0, 1, 2].map((j) => Math.round(this.pos[i * 3 + j]! * 5000)).join(); const l = seen.get(k); if (l) l.push(i); else seen.set(k, [i]); }
      for (const l of seen.values()) if (l.length > 1) {
        const s = new Vector3(); for (const i of l) s.add(new Vector3().fromBufferAttribute(nrm, i)); s.normalize();
        for (const i of l) nrm.setXYZ(i, s.x, s.y, s.z);
      }
    }
    return g;
  }
}

/** [position along the axis, half width, front, back, centre offset across, centre offset forward] */
type Ring = readonly [number, number, number, number, number?, number?];

/** Catmull-Rom densification so profiles are smooth without listing dozens of rings. */
function dense(rings: readonly Ring[], step: number): Ring[] {
  const out: Ring[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const p = [rings[Math.max(0, i - 1)]!, rings[i]!, rings[i + 1]!, rings[Math.min(rings.length - 1, i + 2)]!];
    const n = Math.max(1, Math.round(Math.abs(p[2]![0] - p[1]![0]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1, 2, 3, 4, 5].map((j) => {
        const [a, b, c, d] = p.map((r) => r[j] ?? 0) as [number, number, number, number];
        return j === 0 ? b + (c - b) * t : 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      }) as unknown as Ring);
    }
  }
  out.push(rings[rings.length - 1]!);
  return out;
}

export interface BodySpec { look: Look; keeper: boolean; /** 'far': a handful of triangles for people in the distance */ detail: 'high' | 'low' | 'far'; headless?: boolean; /** something covers the hair */ hat?: boolean }

export function buildBody(spec: BodySpec): BufferGeometry {
  const m = new Mesher(), hi = spec.detail === 'high', far = spec.detail === 'far', seg = hi ? 28 : far ? 8 : 14, st = hi ? 0.022 : far ? 0.12 : 0.05;
  const bulk = 0.96 + spec.look.build * 0.09;
  torso(m, seg, st, bulk, spec.look.silhouette === 'woman'); legs(m, spec, hi ? 20 : far ? 6 : 10, st, bulk); arms(m, spec, hi ? 16 : far ? 6 : 8, st, bulk);
  const ropes = spec.look.style === 'locs'; // their ropes come out of the head's share of the triangles
  if (!spec.headless) head(m, spec, hi ? (ropes ? 60 : 72) : far ? 12 : 26, hi ? (ropes ? 50 : 58) : far ? 10 : 24);
  return m.build();
}

/** Vertical tube (torso, legs): u runs from the back over the left side... front is u = 0.5. */
function column(m: Mesher, region: Region, rings: Ring[], seg: number, weight: (y: number, x: number, z: number) => W, o: { power?: number; v0?: number; v1?: number; capEnd?: boolean; capStart?: boolean; wobble?: number; ao?: (y: number, a: number) => number; loose?: (y: number) => number } = {}): void {
  const y0 = rings[0]![0], y1 = rings[rings.length - 1]![0], pw = o.power ?? 1;
  m.loft(region, rings.map(([y, w, f, b, cx = 0, cz = 0], r) => Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * 2 * Math.PI, s = Math.sin(a), c = -Math.cos(a); // a = 0 back, π front
    const e = (v: number) => Math.sign(v) * Math.abs(v) ** pw;
    const wob = 1 + (o.wobble ?? 0) * Math.sin(a * 5 + r * 1.7) * Math.sin(r * 0.9 + a * 2);
    const x = cx - e(s) * w * wob, z = cz + e(c) * (c > 0 ? f : b) * wob;
    const v = (y0 - y) / (y0 - y1);
    return { p: new Vector3(x, y, z), u: i / seg, v: (o.v0 ?? 0) + v * ((o.v1 ?? 1) - (o.v0 ?? 0)), w: weight(y, x, z), ao: o.ao?.(y, a) ?? 1, loose: o.loose?.(y) ?? 0 };
  })), false, o.capEnd, o.capStart);
}

function torso(m: Mesher, seg: number, st: number, k: number, woman: boolean): void {
  const w = (y: number, x: number): W => {
    if (y < 1.0) return [['hips', 1]];
    if (y < 1.12) return blend('hips', 'spine', sm(1.0, 1.12, y));
    if (y < 1.27) return blend('spine', 'chest', sm(1.12, 1.27, y));
    const c = 0.6 * sm(0.07, 0.17, Math.abs(x)) * sm(1.33, 1.42, y);
    return c > 0.01 ? [['chest', 1 - c], [x > 0 ? 'clavicleL' : 'clavicleR', c]] : [['chest', 1]];
  };
  const g = (r: Ring): Ring => {
    const y=r[0], shoulder=sm(1.2,1.4,y), waist=sm(0.95,1.12,y)*(1-sm(1.12,1.27,y)), hip=1-sm(0.9,1.08,y);
    const width=woman?1-0.065*shoulder-0.055*waist+0.045*hip:1;
    const depth=woman?1-0.025*shoulder-0.04*waist:1;
    return [y, r[1]*k*width,r[2]*k*depth,r[3]*k*depth,r[4]??0,r[5]??0];
  };
  const shirt: Ring[] = ([[1.572, 0.075, 0.066, 0.074, 0, -0.014], [1.555, 0.086, 0.071, 0.082, 0, -0.015], [1.532, 0.116, 0.08, 0.094, 0, -0.014], [1.503, 0.158, 0.094, 0.107, 0, -0.011], [1.466, 0.187, 0.112, 0.117, 0, -0.006], [1.41, 0.2, 0.133, 0.128], [1.345, 0.196, 0.143, 0.131], [1.26, 0.184, 0.131, 0.124], [1.17, 0.171, 0.118, 0.112], [1.08, 0.168, 0.117, 0.114], [0.985, 0.18, 0.126, 0.137], [0.91, 0.193, 0.136, 0.154], [0.845, 0.199, 0.141, 0.158], [0.815, 0.199, 0.14, 0.156]] as Ring[]).map(g);
  const under = (y: number, a: number) => { // armpits, the small of the back, and the fold above the hem
    const sideways = Math.abs(Math.sin(a)) ** 3, pit = sideways * Math.exp(-(((y - 1.36) / 0.09) ** 2)), back = Math.max(0, Math.cos(a)) * Math.exp(-(((y - 1.12) / 0.1) ** 2));
    return 1 - 0.5 * pit - 0.16 * back - 0.14 * sm(0.94, 0.82, y) - 0.25 * sm(1.545, 1.575, y);
  };
  column(m, 'shirt', drape(dense(shirt, st)), seg, w, { power: 0.86, wobble: 0.02, ao: under, loose: (y) => sm(1.12, 0.82, y) });
  // Neck, reaching into both shirt and jaw.
  column(m, 'skin', dense(NECK.map(([y, w, f, b, z]): Ring => [y, w, f, b, 0, z]), st), seg, (y) => (y > 1.6 ? blend('neck', 'head', sm(1.6, 1.68, y)) : blend('chest', 'neck', sm(1.52, 1.58, y))), { ao: (y, a) => 1 - 0.55 * sm(1.585, 1.64, y) * (0.55 - 0.45 * Math.cos(a)) - 0.3 * sm(1.575, 1.54, y) });
  // Seat of the shorts.
  column(m, 'shorts', dense(([[1.06, 0.155, 0.108, 0.105], [0.98, 0.168, 0.115, 0.13], [0.9, 0.175, 0.114, 0.138], [0.84, 0.15, 0.09, 0.108], [0.8, 0.1, 0.06, 0.075]] as Ring[]).map(g), st), seg, () => [['hips', 1]], { power: 0.9, v1: 0.6, capEnd: true, ao: () => 0.62 });
}

/** Horizontal waves in the profile: cloth that hangs instead of a tube. */
const drape = (rings: Ring[]): Ring[] => rings.map((r, i) => { const k = 1 + 0.012 * Math.sin(r[0] * 61 + 1) * sm(1.3, 1.05, r[0]) + 0.006 * Math.sin(i * 1.9); return [r[0], r[1] * k, r[2] * k, r[3] * k, r[4] ?? 0, r[5] ?? 0]; });

function legs(m: Mesher, spec: BodySpec, seg: number, st: number, k: number): void {
  for (const s of ['L', 'R'] as const) {
    const q = s === 'L' ? 1 : -1, cx = 0.095 * q;
    const th = `thigh${s}` as const, sh = `shin${s}` as const, ft = `foot${s}` as const, to = `toe${s}` as const;
    const w = (y: number, x: number): W => {
      if (y > 0.72) { const inner = sm(0.0, 0.05, x * q); return blend(th, 'hips', sm(0.8, 0.95, y) * (1.1 - 0.35 * inner)); }
      if (y > 0.4) return blend(sh, th, sm(0.435, 0.545, y));
      return blend(ft, sh, sm(0.075, 0.125, y));
    };
    const off = (y: number) => cx + q * 0.012 * sm(0.5, 0.75, y);
    const at = (r: readonly [number, number, number, number, number?]): Ring => [r[0], r[1] * k, r[2] * k, r[3] * k, off(r[0]), r[4] ?? 0];
    column(m, 'shorts', dense(([[0.93, 0.066, 0.09, 0.11], [0.86, 0.078, 0.1, 0.118], [0.79, 0.092, 0.107, 0.116], [0.68, 0.102, 0.11, 0.108], [0.62, 0.107, 0.114, 0.109], [0.59, 0.109, 0.116, 0.11]] as const).map(at), st), seg, w, { v0: 0.1, power: 0.95, wobble: 0.045, ao: (y, a) => 1 - 0.42 * sm(0.62, 0.86, y) * Math.max(0, Math.sin(a) * q) - 0.3 * sm(0.78, 0.86, y), loose: (y) => 0.45 * sm(0.78, 0.59, y) });
    column(m, 'skin', dense(([[0.72, 0.082, 0.091, 0.082], [0.64, 0.077, 0.087, 0.078, 0.003], [0.58, 0.069, 0.076, 0.069, 0.004], [0.535, 0.06, 0.065, 0.058, 0.004], [0.495, 0.056, 0.064, 0.049, 0.004], [0.455, 0.051, 0.052, 0.052, 0.002], [0.4, 0.056, 0.048, 0.064, -0.004]] as const).map(at), st), seg, w, { power: 0.95, ao: (y) => 1 - 0.6 * sm(0.53, 0.63, y) - 0.12 * Math.exp(-(((y - 0.475) / 0.02) ** 2)) });
    column(m, 'socks', dense(([[0.452, 0.058, 0.055, 0.058], [0.434, 0.061, 0.056, 0.064], [0.375, 0.066, 0.055, 0.08, -0.007], [0.32, 0.061, 0.052, 0.074, -0.007], [0.25, 0.049, 0.047, 0.056, -0.005], [0.18, 0.041, 0.044, 0.045, -0.003], [0.13, 0.037, 0.043, 0.042, -0.002], [0.095, 0.039, 0.046, 0.046]] as const).map(at), st), seg, w);
    boot(m, cx, q, ft, to, seg, spec.detail === 'high');
  }
}

/** Boot lofted from heel to toe; y0/y1 = sole and upper height of each slice. */
function boot(m: Mesher, cx: number, q: number, ft: BoneName, to: BoneName, seg: number, hi: boolean): void {
  // z, half width, top, sole, lateral offset
  const s: number[][] = [[-0.078, 0.012, 0.075, 0.03, 0], [-0.07, 0.03, 0.115, 0.012, 0], [-0.045, 0.038, 0.132, 0.007, 0], [-0.005, 0.04, 0.138, 0.007, 0], [0.035, 0.041, 0.118, 0.008, 0.001], [0.075, 0.046, 0.09, 0.007, 0.003], [0.12, 0.051, 0.07, 0.005, 0.005], [0.16, 0.048, 0.056, 0.006, 0.003], [0.19, 0.036, 0.045, 0.011, -0.002], [0.205, 0.014, 0.034, 0.02, -0.004]];
  m.loft('boots', s.map(([z = 0, w = 0, top = 0, sole = 0, dx = 0], r) => Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * 2 * Math.PI, sx = Math.sin(a), cy = Math.cos(a);
    const y = cy > 0 ? sole + (top - sole) * (0.38 + 0.62 * cy ** 0.8) : sole + (top - sole) * 0.38 * (1 - Math.abs(cy) ** 0.45);
    const v = Math.max(0, Math.min(1, 1 - (y - sole) / 0.09));
    return { p: new Vector3(cx + q * dx + Math.sign(sx) * Math.abs(sx) ** 0.75 * w, y, z), u: r / (s.length - 1), v: y < sole + 0.012 ? 0.93 : v * 0.75, w: blend(ft, to, sm(0.1, 0.16, z)) };
  })), false, true, true);
  if (!hi) return;
  for (const [x, z] of [[-0.025, -0.05], [0.025, -0.05], [-0.032, 0.1], [0.032, 0.1], [0, 0.155]] as const) {
    m.loft('boots', [0.008, -0.004].map((y) => Array.from({ length: 6 }, (_, i) => ({ p: new Vector3(cx + x + Math.cos((i / 5) * 6.283) * 0.006, y, z + Math.sin((i / 5) * 6.283) * 0.006), u: 0.5, v: 0.95, w: blend(ft, to, z > 0.13 ? 1 : 0) }))), false, true);
  }
}

/** Tube along ±x for arms: rings are [x distance, radius up/down, front, back]. */
function sleeve(m: Mesher, region: Region, q: number, rings: Ring[], seg: number, weight: (d: number) => W, y: number, cap = false, ao: (d: number, up: number) => number = () => 1, loose: (d: number) => number = () => 0): void {
  const a0 = rings[0]![0], a1 = rings[rings.length - 1]![0];
  m.loft(region, rings.map(([d, h, f, b, dy = 0, dz = 0]) => Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    return { p: new Vector3(q * d, y + dy + c * h, dz + s * (s > 0 ? f : b)), u: i / seg, v: (d - a0) / (a1 - a0), w: weight(d), ao: ao(d, c), loose: loose(d) };
  })), q > 0, cap);
}

function arms(m: Mesher, spec: BodySpec, seg: number, st: number, k: number): void {
  const Y = 1.42;
  for (const s of ['L', 'R'] as const) {
    const q = s === 'L' ? 1 : -1, cl = `clavicle${s}` as const, up = `upperArm${s}` as const, fo = `foreArm${s}` as const, ha = `hand${s}` as const;
    const w = (d: number): W => (d < 0.25 ? blend(cl, up, sm(0.12, 0.235, d)) : d < 0.6 ? blend(up, fo, sm(0.42, 0.52, d)) : blend(fo, ha, sm(0.7, 0.745, d)));
    const g = (r: Ring): Ring => [r[0], r[1] * k, r[2] * k, r[3] * k, r[4] ?? 0, r[5] ?? 0];
    const cap: Ring[] = [[0.085, 0.05, 0.07, 0.076, -0.012, -0.008], [0.14, 0.066, 0.078, 0.08, -0.01, -0.006], [0.19, 0.069, 0.074, 0.073, -0.005, -0.003], [0.24, 0.066, 0.068, 0.066, -0.001]];
    const short: Ring[] = [...cap, [0.31, 0.066, 0.066, 0.063], [0.385, 0.069, 0.068, 0.065], [0.412, 0.07, 0.068, 0.065]];
    const long: Ring[] = [...cap, [0.33, 0.058, 0.058, 0.056], [0.44, 0.05, 0.05, 0.05], [0.53, 0.05, 0.051, 0.049], [0.64, 0.042, 0.043, 0.041], [0.72, 0.038, 0.039, 0.037]];
    sleeve(m, 'sleeve', q, dense((spec.keeper ? long : short).map(g), st), seg, w, Y, false, (d, up) => 1 - 0.4 * sm(0.24, 0.12, d) * (0.5 - 0.5 * up) - 0.12 * (0.5 - 0.5 * up), (d) => (spec.keeper ? 0 : 0.5 * sm(0.28, 0.405, d)));
    if (!spec.keeper) sleeve(m, 'skin', q, dense(([[0.28, 0.052, 0.055, 0.052], [0.35, 0.051, 0.055, 0.053, -0.001], [0.41, 0.045, 0.047, 0.047], [0.455, 0.04, 0.041, 0.043], [0.49, 0.042, 0.044, 0.042], [0.535, 0.046, 0.05, 0.043, 0.001], [0.6, 0.041, 0.045, 0.039], [0.68, 0.029, 0.034, 0.032], [0.735, 0.024, 0.031, 0.03]] as Ring[]).map(g), st), seg, w, Y, false, (d, up) => 1 - 0.6 * sm(0.42, 0.33, d) - 0.12 * (0.5 - 0.5 * up));
    hand(m, q, ha, Y, spec, seg);
  }
}

/** Palm down in the rest pose. Gloves are the same shape, larger and padded. */
function hand(m: Mesher, q: number, bone: BoneName, y: number, spec: BodySpec, seg: number): void {
  const G = spec.keeper, r: Region = G ? 'glove' : 'skin', f = G ? 1.42 : 1, w: W = [[bone, 1]], x0 = G ? 0.7 : 0.722;
  sleeve(m, r, q, dense([[x0, 0.024 * f * (G ? 1.25 : 1), 0.028 * f, 0.028 * f], [x0 + 0.035, 0.018 * f, 0.036 * f, 0.036 * f], [x0 + 0.075, 0.017 * f, 0.042 * f, 0.042 * f], [x0 + 0.11, 0.015 * f, 0.041 * f, 0.041 * f], [x0 + 0.124, 0.009 * f, 0.036 * f, 0.036 * f]], 0.02), seg, () => w, y, true);
  const n = Math.max(6, seg >> 1);
  const finger = (x: number, z: number, len: number, rad: number, ang: number, curl: number) => {
    const rows: Vert[][] = []; let px = x, py = y, pz = z, bend = curl * 0.4;
    for (let j = 0; j <= 4; j++) {
      const t = j / 4, rr = rad * (j === 4 ? 0.45 : 1 - t * 0.2), dx = Math.cos(ang) * Math.cos(bend), dy = -Math.sin(bend), dz = Math.sin(ang) * Math.cos(bend);
      rows.push(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * 6.28318, c = Math.cos(a) * rr, s = Math.sin(a) * rr; return { p: new Vector3(q * (px + c * Math.sin(bend) * 0.6 - s * Math.sin(ang)), py + c, pz + s * Math.cos(ang)), u: 0.4 + t * 0.6, v: i / n, w }; }));
      px += (dx * len) / 4; py += (dy * len) / 4; pz += (dz * len) / 4; bend += curl * 0.3;
    }
    m.loft(r, rows, q > 0, true);
  };
  const cu = G ? 0.35 : 0.75;
  [0.031, 0.011, -0.01, -0.03].forEach((z, i) => finger(x0 + 0.112, z * f, [0.066, 0.074, 0.069, 0.054][i]! * (G ? 1.12 : 1), (G ? 0.0148 : 0.0093), (1.5 - i) * (G ? 0.1 : 0.05), cu));
  finger(x0 + 0.035, 0.036 * f, 0.066 * (G ? 1.12 : 1), G ? 0.017 : 0.0115, 0.85, 0.3);
}

/** Heights of the rows: close together where the features are, exactly one at the line of the mouth. */
function faceRows(n: number): number[] {
  const weight = (f: number) => 0.6 + 1.5 * sm(0.03, 0.16, f) * (1 - sm(0.56, 0.72, f)) + 1.1 * (1 - sm(0, 0.06, f)) + 0.9 * sm(0.93, 1, f), S = 400, sum = [0];
  for (let i = 1; i <= S; i++) sum.push(sum[i - 1]! + weight((i - 0.5) / S));
  const rows: number[] = []; let j = 0;
  for (let i = 0; i <= n; i++) { const w = (sum[S]! * i) / n; while (j < S && sum[j + 1]! < w) j++; rows.push(Math.min(0.9985, Math.max(0.0012, (j + (w - sum[j]!) / Math.max(1e-6, (sum[j + 1] ?? sum[j]! + 1) - sum[j]!)) / S))); }
  let near = 0; rows.forEach((f, i) => { if (Math.abs(f - MOUTH) < Math.abs(rows[near]! - MOUTH)) near = i; }); rows[near] = MOUTH;
  return rows;
}

function head(m: Mesher, spec: BodySpec, seg: number, n: number): void {
  const { look } = spec, w: W = [['head', 1]], F = faceOf(look), hi = spec.detail === 'high';
  const point = (a: number, f: number): Vector3 => {
    const p = skull(a, f, F), lift = hairLift(look, a, f, spec.hat) * (hi && !spec.hat ? SOLID : look.style === 'afro' ? 0.75 : 1) + (look.beard > 0.4 ? beardMask(a, f, beardStyleOf(look)) * 0.0045 * look.beard : 0);
    if (lift > 0) p.add(new Vector3(Math.sin(a), f > 0.55 ? ((f - 0.55) * 2.6) ** 1.6 : 0, Math.cos(a)).normalize().multiplyScalar(lift));
    return p;
  };
  // Shadow in the sockets, beside the nose, under lip and jaw. The rest is left to the lights.
  const shade = (a: number, f: number) => {
    const x = Math.abs(Math.sin(a)) * 70, g = (d: number, s: number) => Math.exp(-((d / s) ** 2)); if (Math.cos(a) < 0) return 1;
    return 1 - 0.3 * g(x - 17, 9) * g(f - 0.52, 0.035) - 0.28 * g(x, 15) * g(f - 0.303, 0.014) - 0.16 * g(x, 20) * g(f - 0.175, 0.016) - 0.45 * (1 - sm(0, 0.07, f)) * (1 - sm(1.1, 1.5, Math.abs(a))) - 0.14 * g(x - 32, 15) * g(f - 0.54, 0.03);
  };
  const row = (f: number, low: boolean): Vert[] => Array.from({ length: seg + 1 }, (_, i) => {
    const u = i / seg, a = azimuthOf(u); return { p: point(a, f), u, v: 1 - f, w, ao: shade(a, f), jaw: low ? jawWeight(a, f) : 0 };
  });
  // Two parts that meet at the line of the mouth, so that it can open.
  const rows = faceRows(n), cut = rows.indexOf(MOUTH);
  m.loft('head', rows.slice(0, cut + 1).map((f) => row(f, true)), true, false, true);
  m.loft('head', rows.slice(cut).map((f) => row(f, false)), true, true, false, true);
  if (spec.detail !== 'far') for (const q of [1, -1]) { eye(m, q, w, F, hi, look.silhouette === 'woman'); ear(m, q, w, F, hi); }
  if (hi) mouth(m, w);
  // Long hair is tied back or worn loose, as the person likes.
  if (look.style === 'long' && !spec.hat && (F.line > 0 || spec.detail === 'far')) tail(m, w);
  if (look.style === 'bun' && !spec.hat) knot(m, w, F.line > 0 ? 0.94 : 0.8, hi);
  if (spec.detail === 'far') return;
  if (look.style === 'bob') hang(m, w, F, 1.08, 1.622, 0.011, hi);
  if (look.style === 'long' && F.line <= 0 && !spec.hat) hang(m, w, F, 1.3, 1.575, 0.013, hi);
  if (look.style === 'mullet') hang(m, w, F, 1.95, 1.562, 0.006, hi);
  if (look.style === 'locs') locs(m, w, look, F, hi, spec.hat);
}

/** Ball with the iris in the middle of its texture, and two lids that can shut over it. */
function eye(m: Mesher, q: number, w: W, F: Face, hi: boolean, lashes = false): void {
  const E = hi ? 18 : 8, R = EYE.r * F.eyeSize, c = new Vector3(q * EYE.x * F.eyes, HEAD_Y0 + EYE.f * HEAD_H, EYE.z);
  const at = (phi: number, el: number, r: number) => new Vector3(c.x + Math.sin(phi) * Math.cos(el) * r * EYE.wide, c.y + Math.sin(el) * r, c.z + Math.cos(phi) * Math.cos(el) * r);
  m.loft('eye', Array.from({ length: 7 }, (_, r) => Array.from({ length: E + 1 }, (_, i) => {
    const th = (r / 6) * 1.4 + 0.001, a = (i / E) * 2 * Math.PI, dx = Math.sin(th) * Math.cos(a), dy = Math.sin(th) * Math.sin(a);
    return { p: new Vector3(c.x + dx * R * EYE.wide, c.y + dy * R, c.z + Math.cos(th) * R), u: 0.5 + dx * 0.46, v: 0.5 - dy * 0.46, w };
  })));
  const N = hi ? 14 : 8, SPAN = 1.2, U = columnOf(0);
  for (const up of [1, -1]) {
    const rows = [[0, 0.995], [0, 1.075], [0.1, 1.085], [0.3, 1.09], [0.62, 1.085], [1, 1.02]] as const;
    m.loft('skin', rows.map(([k, r], j) => Array.from({ length: N + 1 }, (_, i) => {
      const t = (i / N) * 2 - 1, corner = Math.abs(t), edge = (up > 0 ? 0.45 * F.open * (1 - corner ** 2.3) : -0.31 * (0.6 + 0.4 * F.open) * (1 - corner ** 2.6)) + (0.06 + F.tilt) * t * q - 0.03, el = edge + (up * 1.38 - edge) * k;
      // The rim of the upper lid carries the lashes.
      const ao = j < (lashes && up > 0 ? 3 : 2) ? (up > 0 ? (lashes ? 0.07 : 0.16) : 0.5) : j === 2 ? (up > 0 ? 0.62 : 0.8) : j === 3 ? 0.86 : 0.78;
      return { p: at(t * SPAN, el, R * r), u: U, v: 0.5, w, ao, tint: [1, 0.93, 0.9] as const, lid: up * (1 - k) * (up > 0 ? 0.68 * F.open : 0.09) * (1 - corner ** 3) };
    })), up > 0);
  }
}

/** Outer rim, the hollow inside it and the lobe. */
function ear(m: Mesher, q: number, w: W, F: Face, hi: boolean): void {
  const c = new Vector3(q * 0.0735, HEAD_Y0 + 0.452 * HEAD_H, -0.007), S = hi ? 20 : 12;
  // [size, distance from the head, light]
  const rings = [[0.1, 0.001, 0.4], [0.45, 0.0005, 0.42], [0.7, 0.004, 0.62], [0.84, 0.006, 0.8], [0.93, 0.0105, 1], [1, 0.0095, 1], [0.99, 0.005, 0.9], [0.8, -0.006, 0.6]] as const;
  m.loft('skin', rings.map(([k, out, ao]) => Array.from({ length: S + 1 }, (_, i) => {
    const a = (i / S) * 2 * Math.PI, low = Math.max(0, -Math.sin(a)), ez = (Math.cos(a) * (0.0175 - low * 0.007) - Math.sin(a) * 0.0055) * k, ey = Math.sin(a) * (0.0315 - low * 0.002) * k * F.earSize;
    return { p: new Vector3(c.x + q * ((F.wide - 1) * 0.05 + out * (1 + 0.5 * F.earOut) + 0.0015 + Math.max(0, -ez) * (0.36 + 0.2 * F.earOut)), c.y + ey, c.z + ez * F.earSize), u: 0.5, v: 0.5, w, ao, tint: [1.04, 0.92, 0.9] as const };
  })), q < 0, false, true);
}

/** What shows when somebody shouts: a dark hollow and two rows of teeth. */
function mouth(m: Mesher, w: W): void {
  const y = HEAD_Y0 + MOUTH * HEAD_H, tooth = [1.0, 0.98, 0.9] as const, dark = [0.13, 0.018, 0.02] as const, cell = { u: 0.03, v: 0.03, w };
  m.loft('eye', [[1.28, 0.0865], [1.15, 0.078], [0.7, 0.064], [0.05, 0.058]].map(([k = 0, z = 0]) => Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI, s = Math.sin(a), x = Math.cos(a) * 0.021 * k;
    return { ...cell, p: new Vector3(x, y + s * 0.0045 * k, z - x * x * 14), tint: dark, jaw: s < -0.01 ? 1 : 0 };
  })), true);
  for (const up of [1, -1]) m.loft('eye', [0.0005, 0.0078].map((h) => Array.from({ length: 11 }, (_, i) => {
    const x = (i / 5 - 1) * 0.0175; return { ...cell, p: new Vector3(x, y + up * h, 0.0865 - x * x * 15), tint: tooth, ao: 0.82 - Math.abs(x) * 18, jaw: up < 0 ? 1 : 0 };
  })), up > 0);
}

/** Tied-back hair: knot and short tail at the back of the crown. */
function tail(m: Mesher, w: W): void {
  const c = [[0, 1.775, -0.08, 0.014], [0, 1.778, -0.1, 0.024], [0, 1.77, -0.122, 0.028], [0, 1.748, -0.137, 0.024], [0, 1.71, -0.139, 0.02], [0, 1.665, -0.133, 0.013], [0, 1.635, -0.128, 0.004]];
  m.loft('head', c.map(([x = 0, y = 0, z = 0, r = 0], j) => Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * 6.28318; return { p: new Vector3(x + Math.cos(a) * r, y + Math.sin(a) * r * (j < 4 ? 0.9 : 0.35), z + Math.sin(a) * r * (j < 4 ? 0.3 : 0.9)), u: 0.02 + (i / 10) * 0.1, v: 0.06 + (j / 6) * 0.1, w }; })), false, true, true);
}

/** Where hanging or tied hair takes its colour in the head's texture: the back of the crown. */
const HAIR_UV = (u: number, v: number) => ({ u: 0.015 + u * 0.09, v: 0.07 + v * 0.16 });

/** A man bun or top knot. */
function knot(m: Mesher, w: W, f: number, hi: boolean): void {
  const c = skull(Math.PI, f, NEUTRAL).add(new Vector3(0, 0.017, -0.006)), S = hi ? 14 : 8;
  m.loft('head', Array.from({ length: 7 }, (_, j) => Array.from({ length: S + 1 }, (_, i) => {
    const th = (j / 6) * Math.PI, a = (i / S) * 6.28318, r = Math.max(0.001, Math.sin(th)) * 0.031 * (1 + 0.07 * Math.sin(a * 5 + j * 2));
    return { p: new Vector3(c.x + Math.cos(a) * r, c.y - Math.cos(th) * 0.024, c.z + Math.sin(a) * r), ...HAIR_UV(i / S, j / 6), w };
  })), false);
}

/** Hair that hangs from the sides and the back down to the height `low`, seen from outside and inside. */
function hang(m: Mesher, w: W, F: Face, from: number, low: number, out: number, hi: boolean): void {
  const S = hi ? 26 : 16, R = 4;
  const at = (u: number, v: number, inset: number): Vector3 => {
    const a = from + (2 * Math.PI - 2 * from) * u, edge = Math.min(1, Math.min(u, 1 - u) * 5), tip = 0.026 * Math.abs(Math.sin(u * 31) * Math.sin(u * 13 + 1)) + (1 - edge) * 0.04;
    const y0 = HEAD_Y0 + 0.74 * HEAD_H, y = y0 + (low + tip * v - y0) * v, p = skull(a, Math.max(0.4, (y - HEAD_Y0) / HEAD_H), F);
    const k = out * (0.4 + 0.6 * edge) + 0.008 * Math.sin(Math.PI * v) + 0.0028 * Math.sin(u * 83) * v + 0.004 * Math.sin(u * 29) * v - 0.009 * v ** 3 + 0.012 * Math.exp(-(((Math.PI - Math.abs(a - Math.PI) - 1.65) / 0.45) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.1)) - inset, shrink = y < HEAD_Y0 + 0.4 * HEAD_H ? 1 - 1.1 * (HEAD_Y0 + 0.4 * HEAD_H - y) : 1;
    return new Vector3(p.x * shrink + Math.sin(a) * k, y, p.z * shrink + Math.cos(a) * k);
  };
  for (const inner of [false, true]) m.loft('head', Array.from({ length: R + 1 }, (_, j) => Array.from({ length: S + 1 }, (_, i) => ({ p: at(i / S, j / R, inner ? 0.005 : 0), ...HAIR_UV((i % 6) / 6, j / R), w, ao: (inner ? 0.45 : 0.98 - 0.12 * (j / R)) * (0.74 + 0.26 * Math.abs(Math.sin(i * 1.9) * Math.sin(i * 0.77 + 2) + (j % 2) * 0.35)) }))), !inner);
}

/** Short locs: a head full of little ropes that leave the scalp, bend and hang. */
function locs(m: Mesher, w: W, look: Look, F: Face, hi: boolean, hat = false): void {
  const n = hi ? 150 : 70, sides = hi ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = ((i * 2.39996) % 6.28318) - Math.PI, f = (hat ? 0.4 : 0.46) + (hat ? 0.22 : 0.52) * ((i + 0.5) / n);
    if (hairMask(look, a, f) < 0.8 || (Math.cos(a) > 0.4 && f < 0.85)) continue;
    const p = skull(a, f, F), out = new Vector3(Math.sin(a), Math.max(0, f - 0.6) * 2, Math.cos(a)).normalize(), len = 0.044 + 0.022 * Math.abs(Math.sin(i * 7.3)), front = Math.max(0, Math.cos(a));
    p.addScaledVector(out, hairLift(look, a, f, hat) * 0.45);
    const path = [p, p.clone().addScaledVector(out, len * 0.3).add(new Vector3(0, -len * 0.08, 0)), p.clone().addScaledVector(out, len * (0.46 - 0.2 * front)).add(new Vector3(0, -len * 0.55, 0)), p.clone().addScaledVector(out, len * (0.46 - 0.2 * front)).add(new Vector3(0, -len * (1.05 - 0.4 * front), 0))];
    const x = new Vector3(out.z, 0, -out.x).normalize(), z = new Vector3().crossVectors(x, out).normalize();
    m.loft('head', path.map((c, j) => Array.from({ length: sides + 1 }, (_, k) => { const t = (k / sides) * 6.28318, r = [0.0064, 0.0063, 0.0058, 0.004][j]!; return { p: c.clone().addScaledVector(x, Math.cos(t) * r).addScaledVector(z, Math.sin(t) * r), ...HAIR_UV((i % 7) / 7 + k * 0.01, (j / 3) * 0.8), w, ao: 0.62 + 0.13 * j + 0.08 * (i % 3) }; })), false, true);
  }
}
