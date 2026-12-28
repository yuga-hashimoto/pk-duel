import { Vector3 } from 'three';
import { clamp, smooth as sm, track, type Key } from '../core/mathx';
import type { Look } from '../core/roster';
import { hash } from './noise';

/**
 * Shape of a human head, shared by the mesh, the paint and the relief, so a crease in the texture always sits in the crease of the mesh.
 * a = azimuth (0 = face, ±π = back), f = height (0 = under the chin, 1 = crown). Rest pose of the rig: metres, facing +z.
 */
export const HEAD_Y0 = 1.597, HEAD_H = 0.238;
/** the skull sits a little in front of its joint */
const FORWARD = 0.008;
/** How square the horizontal section is: 1 = ellipse. Faces are flatter than an ellipse. */
const SQUARE = 0.86;
/** Heights of the features. */
export const MOUTH = 0.232, EYE = { x: 0.0318, f: 0.503, z: 0.0752, r: 0.0118, wide: 1.2 } as const;

/** Half width, front and back of the skull in millimetres by height; the crown closes separately. */
const WIDTH: readonly Key[] = [[0, 41], [0.06, 45], [0.12, 50], [0.2, 57.5], [0.3, 63], [0.38, 68], [0.46, 71.5], [0.56, 74.5], [0.68, 77.5], [0.78, 78.5], [1, 78.5]];
const FRONT: readonly Key[] = [[0, 78], [0.08, 81.5], [0.16, 82.5], [0.26, 84], [0.36, 85], [0.46, 85.5], [0.56, 88], [0.66, 91], [0.76, 92], [1, 90]];
const BACK: readonly Key[] = [[0, 60], [0.1, 68], [0.2, 79], [0.3, 86], [0.42, 93], [0.55, 99], [0.68, 101.5], [0.8, 100], [1, 98]];

/** What makes one face different from another. All factors around 1. */
export interface Face { nose: number; noseWide: number; jaw: number; lips: number; brow: number; cheek: number; chin: number; eyes: number }
/** The same person always has the same face; people with other hair, skin or build have another one. */
export function faceOf(l: Look): Face {
  let n = 7; for (const c of `${l.skin}${l.hair}${l.style}${l.beard}${l.build}`) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0;
  const r = (i: number, lo: number, hi: number) => lo + (hi - lo) * hash((n % 9973) + i * 13.7);
  const shape = l.silhouette === 'woman' ? { jaw: 0.93, brow: 0.76, chin: 0.9 } : { jaw: 1, brow: 1, chin: 1 };
  return { nose: r(1, 0.86, 1.16), noseWide: r(2, 0.88, 1.24), jaw: (r(3, 0.94, 1.03) + l.build * 0.05) * shape.jaw, lips: r(4, 0.75, 1.35), brow: r(5, 0.7, 1.35) * shape.brow, cheek: r(6, 0.7, 1.3), chin: r(7, 0.7, 1.35) * shape.chin, eyes: r(8, 0.94, 1.05) };
}

/** Texture columns are closer together on the face than on the back of the head. */
const DENSE = 0.42;
export const azimuthOf = (u: number): number => { const t = u * 2 - 1; return Math.PI * (DENSE * t + (1 - DENSE) * t ** 3); };
export function columnOf(a: number): number {
  const y = clamp(a / Math.PI, -1, 1); let t = y;
  for (let i = 0; i < 7; i++) t -= (DENSE * t + (1 - DENSE) * t ** 3 - y) / (DENSE + 3 * (1 - DENSE) * t * t);
  return clamp(t, -1, 1) * 0.5 + 0.5;
}
/** Azimuth of the point x millimetres beside the middle of the face at height f. */
export const azimuthAt = (x: number, f: number): number => Math.sign(x) * Math.asin(Math.min(1, Math.abs(x) / track(WIDTH, f)) ** (1 / SQUARE));

const G = (d: number, s: number) => Math.exp(-((d / s) ** 2));
const crown = (f: number) => (f > 0.6 ? Math.sqrt(Math.max(0, 1 - ((f - 0.6) / 0.4) ** 2.5)) : 1);

/** Relief of the face in millimetres towards the front, x beside the middle, h = height. */
function features(x: number, h: number, F: Face): number {
  const X = Math.abs(x);
  let z = 4.6 * F.brow * G(X - 21, 17) * G(h - 0.583, 0.03) - 1.4 * G(x, 8) * G(h - 0.6, 0.03); // brow ridge
  z -= 9.4 * G(X - EYE.x * 1000, 13.5) * G(h - EYE.f + 0.002, 0.045) + 3 * G(X - 15, 6) * G(h - 0.52, 0.035); // eye sockets, deepest beside the nose
  z += 3.6 * F.cheek * G(X - 47, 14) * G(h - 0.41, 0.065) - 2.6 * G(X - 44, 14) * G(h - 0.25, 0.07) / F.cheek; // cheekbone and the hollow below
  // Nose: narrow bridge, round tip, wings.
  const along = track([[0.3, 0], [0.322, 7], [0.345, 20], [0.37, 25], [0.4, 22.5], [0.46, 15], [0.52, 8], [0.56, 3.5], [0.6, 0]], h) * F.nose;
  const half = track([[0.3, 13], [0.345, 12.5], [0.37, 10.5], [0.42, 8.6], [0.5, 7.4], [0.58, 11]], h) * (h < 0.42 ? F.noseWide : 1);
  z += along * Math.exp(-(Math.abs(x / half) ** 2.3));
  z += 7.5 * G(X - 12.2 * F.noseWide, 4.6) * G(h - 0.338, 0.021) - 4.2 * G(X - 6.6 * F.noseWide, 3.2) * G(h - 0.316, 0.0085);
  z -= 1.7 * G(X - 23 - (0.34 - h) * 58, 4.2) * sm(0.2, 0.25, h) * (1 - sm(0.33, 0.37, h)); // fold from the wing to the corner of the mouth
  // Mouth: the mound of the teeth, two lips, the line between them, the groove under the nose.
  const lip = 1 - sm(11, 26, X);
  z += 3.4 * G(x, 25) * G(h - 0.235, 0.072) + lip * F.lips * (3.4 * G(h - MOUTH - 0.0165, 0.0135) + 4.3 * G(h - MOUTH + 0.0215, 0.0155)) - 2.8 * lip * G(h - MOUTH, 0.006);
  z -= 0.9 * G(x, 3.4) * G(h - 0.284, 0.018) + 1.6 * G(X - 27, 5) * G(h - MOUTH, 0.02);
  z -= 2.2 * G(x, 18) * G(h - 0.158, 0.02); z += 5.4 * F.chin * G(x, 16) * G(h - 0.075, 0.052); // chin
  return z;
}

/** A point on the bare skin. */
export function skull(a: number, f: number, F: Face): Vector3 {
  const A = Math.abs(a), s = Math.sin(a), c = Math.cos(a), front = c > 0;
  // The jaw rises from the chin to the ear, and everything above makes room for it.
  const rise = 0.185 * sm(0.62, 1.5, A) * (1 - 0.75 * sm(1.7, 2.5, A)) * (1 - sm(0, 0.44, f)), h = f + rise;
  const close = (f < 0.075 ? Math.sqrt(Math.max(0, 1 - (1 - f / 0.075) ** 2)) : 1) * crown(f);
  const jaw = 1 + (F.jaw - 1) * (1 - sm(0.2, 0.5, h));
  const e = (v: number) => Math.sign(v) * Math.abs(v) ** SQUARE;
  const X = track(WIDTH, h) * jaw * close * e(s);
  let Z = front ? track(FRONT, h) * close * e(c) : -track(BACK, h) * close * e(-c);
  let out = 3 * G(A - 1.18, 0.24) * G(h - 0.215, 0.07) - 2.6 * G(A - 0.98, 0.3) * G(h - 0.61, 0.09); // angle of the jaw, temples
  if (front) { const k = sm(0.05, 0.4, c) * (f < 0.03 ? f / 0.03 : 1); Z += features(X, h, F) * k; } else out *= 0.4;
  const y = f < 0.075 ? 0.075 * (f / 0.075) ** 2 + 0.05 * (1 - f / 0.075) ** 2 : f;
  const p = new Vector3((X + s * out) / 1000, HEAD_Y0 + (y + rise) * HEAD_H, (Z + c * out) / 1000 + FORWARD);
  // Behind the ears there is no underside: the skull runs down into the neck, its last rows lie on the skin of it.
  const into = sm(1.35, 1.95, A) * (1 - sm(0.06, 0.4, f)); if (into <= 0) return p;
  const n = neckAt(p.y), over = 0.0006;
  return p.lerp(new Vector3(s * (n.w + over), p.y, n.z + c * ((front ? n.f : n.b) + over)), into);
}

/** The neck as [height, half width, front, back, centre]; head and body both follow it. */
export const NECK = [[1.672, 0.05, 0.03, 0.048, -0.018], [1.64, 0.056, 0.04, 0.054, -0.017], [1.605, 0.06, 0.05, 0.058, -0.016], [1.57, 0.066, 0.057, 0.064, -0.015], [1.54, 0.08, 0.062, 0.071, -0.016], [1.505, 0.095, 0.064, 0.074, -0.016]] as const;
const col = (i: 1 | 2 | 3 | 4): Key[] => [...NECK].reverse().map((r) => [r[0], r[i]]);
const NW = col(1), NF = col(2), NB = col(3), NZ = col(4);
const neckAt = (y: number) => ({ w: track(NW, y), f: track(NF, y), b: track(NB, y), z: track(NZ, y) });

/** How far a point of the lower face follows the jaw, 0..1; everything above the line of the mouth stays. */
export function jawWeight(a: number, f: number): number {
  const A = Math.abs(a); if (f > MOUTH || Math.cos(a) <= 0) return 0;
  const lip = 1 - sm(12, 25, Math.sin(A) * 62); return Math.max(0, lip + (1 - sm(0.7, 1.3, A) - lip) * sm(0, 0.07, MOUTH - f));
}
/** GLSL: turns `transformed` around the hinge of the jaw by `weight`. The hinge is given as y and z. */
export const jawTurn = (weight: string, y: number, z: number): string => `if (${weight} > 0.0) { float a = uFace.y * ${weight} * 0.24, s = sin(a), c = cos(a); vec2 o = vec2(${y.toFixed(5)}, ${z.toFixed(5)}), d = transformed.yz - o; transformed.yz = o + vec2(c * d.x - s * d.y, s * d.x + c * d.y); }`;
export const HINGE = HEAD_Y0 + 0.42 * HEAD_H;

/** 0..1 hair coverage at azimuth a and height f. Shared by paint, geometry and the loose strands. */
export function hairMask(l: Look, a: number, f: number): number {
  const s = Math.abs(a);
  // Hairline: forehead with temple recession, sideburn in front of the ear, nape behind.
  const line = s < 0.55 ? 0.785 - 0.02 * Math.cos(s * 5) : s < 0.95 ? 0.801 - (s - 0.55) * 0.3 : s < 1.3 ? 0.681 - (s - 0.95) * 0.75 : s < 1.75 ? 0.5 + (s - 1.3) * 0.25 : 0.6 - (s - 1.75) * 0.32;
  let m = sm(line - 0.014, line + 0.035, f + 0.008 * Math.sin(a * 23) * Math.sin(a * 9));
  if (l.style === 'fade') m *= 0.25 + 0.75 * sm(0.6, 0.86, f);
  if (l.style === 'mohawk') m *= Math.max(0.12, 1 - sm(0.028, 0.045, Math.abs(Math.sin(a)) * Math.sqrt(Math.max(0, 1 - (2 * f - 1.05) ** 2)) * 0.075) * 0.88);
  return m;
}
export const beardMask = (a: number, f: number): number => {
  const s = Math.abs(a), X = Math.sin(s) * 62;
  // Moustache under the nose, bare lips, chin and jaw up to the sideburns; cheeks thin out upwards.
  const top = s < 0.42 ? 0.302 : 0.272 + (s - 0.42) * 0.12, lips = sm(0.75, 1.15, Math.hypot(X / 25, (f - MOUTH) / 0.036)), under = 1 - 0.75 * G(X, 9) * G(f - 0.175, 0.012);
  return sm(top, top - 0.045, f) * lips * under * (1 - sm(1.42, 1.7, s));
};

/** Length of the hair in metres. `hat`: pressed flat under something. */
export function hairLift(l: Look, a: number, f: number, hat = false): number {
  const m = hairMask(l, a, f); if (m <= 0 || l.style === 'shaved') return 0;
  const top = sm(0.62, 0.93, f), front = Math.max(0, Math.cos(a));
  const t = l.style === 'curly' ? 0.021 + 0.011 * top + 0.004 * Math.sin(a * 13 + f * 31) * Math.sin(f * 47 + a * 5)
    : l.style === 'long' ? 0.011 + 0.003 * top : l.style === 'mohawk' ? 0.001 + 0.03 * sm(0.3, 0.9, m) * (0.75 + 0.25 * front)
      : l.style === 'fade' ? 0.0012 + 0.0135 * sm(0.68, 0.92, f) * (0.85 + 0.25 * front) : 0.0055 + 0.0085 * top * (0.8 + 0.45 * front);
  return t * m * (hat ? 0.55 : 1);
}
