import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { BONES } from '../core/rig';
import type { Look } from '../core/roster';
import type { BoneName } from '../core/types';
import { hairMask, beardMask, hash, REGION, SIZE, type Region } from './atlas';

const INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<BoneName, number>;
type W = readonly (readonly [BoneName, number])[];
interface Vert { p: Vector3; u: number; v: number; w: W; /** 0..1 light that reaches this spot (painted-in ambient shadow) */ ao?: number; /** 0..1 how freely the cloth swings */ loose?: number }

const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const blend = (a: BoneName, b: BoneName, t: number): W => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);

/** Collects lofted parts into one skinned geometry. */
class Mesher {
  private pos: number[] = []; private uv: number[] = []; private si: number[] = []; private sw: number[] = []; private idx: number[] = []; private ao: number[] = []; private loose: number[] = [];
  private readonly parts: [number, number][] = [];

  /** Rows of equally long vertex rings; `flip` for parts whose rings run the other way round. */
  loft(region: Region, rows: Vert[][], flip = false, capEnd = false, capStart = false): void {
    const base = this.pos.length / 3, n = rows[0]!.length, [rx, ry, rw, rh] = REGION[region];
    const push = (v: Vert) => {
      this.pos.push(v.p.x, v.p.y, v.p.z); const o = v.ao ?? 1; this.ao.push(o, o * (0.985 + 0.015 * o), o); this.loose.push(v.loose ?? 0);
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
    this.parts.push([base, this.pos.length / 3]);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.sw), 4));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.ao), 3)); g.setAttribute('loose', new BufferAttribute(new Float32Array(this.loose), 1));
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

export interface BodySpec { look: Look; keeper: boolean; detail: 'high' | 'low'; headless?: boolean }

export function buildBody(spec: BodySpec): BufferGeometry {
  const m = new Mesher(), hi = spec.detail === 'high', seg = hi ? 28 : 14, st = hi ? 0.022 : 0.05;
  const bulk = 0.96 + spec.look.build * 0.09;
  torso(m, seg, st, bulk); legs(m, spec, hi ? 20 : 10, st, bulk); arms(m, spec, hi ? 16 : 8, st, bulk);
  if (!spec.headless) head(m, spec, hi ? 44 : 22, hi ? 40 : 20);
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

function torso(m: Mesher, seg: number, st: number, k: number): void {
  const w = (y: number, x: number): W => {
    if (y < 1.0) return [['hips', 1]];
    if (y < 1.12) return blend('hips', 'spine', sm(1.0, 1.12, y));
    if (y < 1.27) return blend('spine', 'chest', sm(1.12, 1.27, y));
    const c = 0.6 * sm(0.07, 0.17, Math.abs(x)) * sm(1.33, 1.42, y);
    return c > 0.01 ? [['chest', 1 - c], [x > 0 ? 'clavicleL' : 'clavicleR', c]] : [['chest', 1]];
  };
  const g = (r: Ring): Ring => [r[0], r[1] * k, r[2] * k, r[3] * k, r[4] ?? 0, r[5] ?? 0];
  const shirt: Ring[] = ([[1.575, 0.068, 0.062, 0.066, 0, -0.012], [1.556, 0.08, 0.068, 0.078, 0, -0.013], [1.53, 0.112, 0.08, 0.092, 0, -0.012], [1.498, 0.155, 0.096, 0.106, 0, -0.009], [1.462, 0.19, 0.112, 0.116, 0, -0.005], [1.41, 0.203, 0.131, 0.127], [1.345, 0.197, 0.143, 0.13], [1.26, 0.187, 0.134, 0.125], [1.17, 0.176, 0.124, 0.115], [1.08, 0.175, 0.126, 0.119], [0.985, 0.194, 0.136, 0.145], [0.91, 0.212, 0.144, 0.161], [0.845, 0.219, 0.149, 0.166], [0.815, 0.217, 0.146, 0.163]] as Ring[]).map(g);
  const under = (y: number, a: number) => { // armpits, the small of the back, and the fold above the hem
    const sideways = Math.abs(Math.sin(a)) ** 3, pit = sideways * Math.exp(-(((y - 1.36) / 0.09) ** 2)), back = Math.max(0, Math.cos(a)) * Math.exp(-(((y - 1.12) / 0.1) ** 2));
    return 1 - 0.5 * pit - 0.16 * back - 0.14 * sm(0.94, 0.82, y) - 0.25 * sm(1.545, 1.575, y);
  };
  column(m, 'shirt', drape(dense(shirt, st)), seg, w, { power: 0.86, wobble: 0.02, ao: under, loose: (y) => sm(1.12, 0.82, y) });
  // Neck, reaching into both shirt and jaw.
  column(m, 'skin', dense([[1.67, 0.05, 0.036, 0.062, 0, -0.02], [1.63, 0.054, 0.044, 0.063, 0, -0.018], [1.59, 0.057, 0.051, 0.063, 0, -0.014], [1.55, 0.064, 0.057, 0.066, 0, -0.013], [1.51, 0.075, 0.06, 0.066, 0, -0.014]], st), seg, (y) => (y > 1.6 ? blend('neck', 'head', sm(1.6, 1.68, y)) : blend('chest', 'neck', sm(1.52, 1.58, y))), { ao: (y, a) => 1 - 0.55 * sm(1.585, 1.64, y) * (0.55 - 0.45 * Math.cos(a)) - 0.3 * sm(1.575, 1.54, y) });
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
    column(m, 'shorts', dense(([[0.93, 0.076, 0.096, 0.116], [0.86, 0.097, 0.108, 0.126], [0.77, 0.108, 0.111, 0.115], [0.68, 0.113, 0.113, 0.11], [0.6, 0.119, 0.118, 0.112], [0.565, 0.121, 0.12, 0.113]] as const).map(at), st), seg, w, { v0: 0.1, power: 0.95, wobble: 0.045, ao: (y, a) => 1 - 0.42 * sm(0.62, 0.86, y) * Math.max(0, Math.sin(a) * q) - 0.3 * sm(0.78, 0.86, y), loose: (y) => 0.45 * sm(0.78, 0.57, y) });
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
    const cap: Ring[] = [[0.085, 0.056, 0.074, 0.079, -0.01, -0.008], [0.14, 0.074, 0.083, 0.085, -0.007, -0.006], [0.19, 0.078, 0.08, 0.079, -0.001, -0.003], [0.24, 0.073, 0.073, 0.071]];
    const short: Ring[] = [...cap, [0.31, 0.07, 0.069, 0.066], [0.375, 0.074, 0.071, 0.068], [0.395, 0.074, 0.071, 0.068]];
    const long: Ring[] = [...cap, [0.33, 0.058, 0.058, 0.056], [0.44, 0.05, 0.05, 0.05], [0.53, 0.05, 0.051, 0.049], [0.64, 0.042, 0.043, 0.041], [0.72, 0.038, 0.039, 0.037]];
    sleeve(m, 'sleeve', q, dense((spec.keeper ? long : short).map(g), st), seg, w, Y, false, (d, up) => 1 - 0.4 * sm(0.24, 0.12, d) * (0.5 - 0.5 * up) - 0.12 * (0.5 - 0.5 * up), (d) => (spec.keeper ? 0 : 0.5 * sm(0.28, 0.39, d)));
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

const HEAD_Y0 = 1.597, HEAD_H = 0.238;
/** Head surface at azimuth a (0 = face) and height f (0..1); skull plus smooth facial features. */
function skull(a: number, f: number, look: Look, hair: boolean): Vector3 {
  const v = f * 2 - 1, ring = Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 2.35)), front = Math.cos(a) > 0;
  const jaw = 1 - sm(0.46, 0.0, f) * (front ? 0.24 : 0.1) + 0.035 * Math.exp(-(((f - 0.27) / 0.12) ** 2));
  let x = Math.sin(a) * 0.0785 * ring * jaw, z = Math.cos(a) * (front ? 0.092 : 0.1) * ring;
  if (front) z += sm(0.42, 0.02, f) * 0.016 * Math.cos(a) - sm(0.72, 1, f) * 0.012;
  else z += sm(0.38, 0, f) * 0.042 * -Math.cos(a) * ring; // nape instead of a ball
  const y = HEAD_Y0 + f * HEAD_H;
  const n = new Vector3(Math.sin(a), v * 0.35, Math.cos(a)).normalize(), A = Math.abs(a);
  const bump = (ca: number, cf: number, sa: number, sf: number, h: number) => h * Math.exp(-(((A - ca) / sa) ** 2) - ((f - cf) / sf) ** 2);
  let d = bump(0.36, 0.57, 0.32, 0.035, 0.0048) + bump(0.72, 0.4, 0.26, 0.075, 0.0055) - bump(0.78, 0.25, 0.26, 0.09, 0.0022) - bump(0.42, 0.487, 0.19, 0.045, 0.0098) + bump(0.4, 0.3, 0.2, 0.08, 0.0025);
  d += bump(0, 0.225, 0.26, 0.022, 0.0045) + bump(0, 0.18, 0.2, 0.018, 0.004) - bump(0, 0.203, 0.3, 0.007, 0.003) + bump(0, 0.055, 0.22, 0.05, 0.007) + bump(1.15, 0.14, 0.25, 0.07, 0.004) - bump(0, 0.125, 0.25, 0.02, 0.002);
  x += n.x * d; z += n.z * d;
  // Nose: a wedge that widens and sticks out towards the tip.
  const along = sm(0.53, 0.325, f) * sm(0.262, 0.31, f), half = 0.055 + 0.13 * sm(0.42, 0.32, f);
  z += (0.007 * sm(0.55, 0.5, f) * sm(0.26, 0.34, f) + 0.0185 * along) * Math.exp(-((A / half) ** 2) * 0.9);
  z += 0.006 * Math.exp(-(((A - 0.16) / 0.07) ** 2) - ((f - 0.312) / 0.022) ** 2);
  if (hair) {
    const mk = hairMask(look, a, f), clump = Math.sin(a * 13 + f * 31) * Math.sin(f * 47 + a * 5);
    const t = look.style === 'shaved' ? 0 : look.style === 'curly' ? 0.024 + 0.007 * clump + 0.004 * hash(Math.round(a * 9) + Math.round(f * 21) * 13) : look.style === 'long' ? 0.013 : look.style === 'mohawk' ? 0.026 * sm(0.3, 0.9, mk) + 0.001 : look.style === 'fade' ? 0.011 : 0.009;
    const e = t * mk * (0.55 + 0.45 * sm(0.6, 0.95, f)) + (look.beard > 0.4 ? beardMask(a, f) * 0.006 * look.beard : 0);
    const o = new Vector3(Math.sin(a) * ring, (v + 0.1) * (f > 0.6 ? 1 : 0.2), Math.cos(a) * ring).normalize();
    x += o.x * e; z += o.z * e; return new Vector3(x, y + o.y * e, z + 0.008);
  }
  return new Vector3(x, y, z + 0.008);
}

function head(m: Mesher, spec: BodySpec, seg: number, rows: number): void {
  const { look } = spec, w: W = [['head', 1]];
  const grid: Vert[][] = [];
  for (let r = 0; r <= rows; r++) {
    // cosine spacing: small triangles at crown and chin, none collapsed to a spike
    const f = 0.5 - 0.5 * Math.cos((Math.PI * (r + 0.02)) / (rows + 0.04));
    grid.push(Array.from({ length: seg + 1 }, (_, i) => {
      const t = (i / seg) * 2 - 1, a = Math.PI * (0.55 * t + 0.45 * t ** 3); // denser on the face
      return { p: skull(a, f, look, true), u: a / (2 * Math.PI) + 0.5, v: 1 - f, w };
    }));
  }
  m.loft('head', grid, true, true, true);
  const E = spec.detail === 'high' ? 14 : 8;
  for (const q of [1, -1]) {
    // Eyeball, iris in the middle of its texture.
    const c = new Vector3(q * 0.0332, HEAD_Y0 + 0.49 * HEAD_H, 0.0752), R = 0.0128;
    m.loft('eye', Array.from({ length: 7 }, (_, r) => Array.from({ length: E + 1 }, (_, i) => {
      const th = (r / 6) * 1.45 + 0.001, a = (i / E) * 2 * Math.PI;
      return { p: new Vector3(c.x + Math.sin(th) * Math.cos(a) * R, c.y + Math.sin(th) * Math.sin(a) * R * 0.68, c.z + Math.cos(th) * R), u: 0.5 + Math.cos(a) * (r / 6) * 0.42, v: 0.5 - Math.sin(a) * (r / 6) * 0.42 * 0.62, w };
    })));
    // Ear: a tilted shell with a rolled rim.
    const er = new Vector3(q * 0.0745, HEAD_Y0 + 0.455 * HEAD_H, -0.008);
    m.loft('skin', [[0.2, 0.004], [0.62, 0.0], [0.86, 0.007], [1, 0.011], [0.98, 0.004], [0.8, -0.006]].map(([k = 0, out = 0]) => Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * 2 * Math.PI, ez = Math.cos(a) * 0.0165 * k - Math.sin(a) * 0.006 * k, ey = Math.sin(a) * 0.031 * k * (Math.sin(a) < 0 ? 0.92 : 1);
      return { p: new Vector3(er.x + q * (out + 0.004 + Math.max(0, -ez) * 0.45), er.y + ey, er.z + ez), u: 0.5, v: 0.5, w };
    })), q < 0, false, true);
  }
  if (look.style === 'long') tail(m, w);
}

/** Tied-back hair: knot and short tail at the back of the crown. */
function tail(m: Mesher, w: W): void {
  const c = [[0, 1.775, -0.098, 0.012], [0, 1.778, -0.113, 0.026], [0, 1.77, -0.135, 0.03], [0, 1.748, -0.15, 0.024], [0, 1.71, -0.152, 0.02], [0, 1.665, -0.146, 0.012], [0, 1.64, -0.142, 0.003]];
  m.loft('head', c.map(([x = 0, y = 0, z = 0, r = 0], j) => Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * 6.28318; return { p: new Vector3(x + Math.cos(a) * r, y + Math.sin(a) * r * (j < 4 ? 0.9 : 0.35), z + Math.sin(a) * r * (j < 4 ? 0.3 : 0.9)), u: 0.02 + (i / 10) * 0.1, v: 0.06 + (j / 6) * 0.1, w }; })), false, true, true);
}
