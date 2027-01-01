import { Vector3 } from 'three';
import { clamp, smooth as sm, track, type Key } from '../core/mathx';
import type { BeardStyle, FaceShape, Look } from '../core/roster';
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

export type Face = FaceShape;
/** Head shapes to start from; each person then strays from theirs. */
const SHAPES: readonly Partial<Face>[] = [
  {}, // oval
  { wide: 1.07, jaw: 1.04, angle: 0.3, full: 1.15, chinLong: -0.9, chinWide: 1.15, nose: 0.94 }, // round
  { jaw: 1.12, angle: 2, chinWide: 1.45, chin: 1.2, full: -0.1 }, // square
  { wide: 0.93, chinLong: 1.15, noseLong: 1.09, forehead: 0.8, jaw: 0.97 }, // long
  { jaw: 0.9, angle: 0.6, chinWide: 0.76, cheek: 1.45, forehead: 0.6, chin: 1.15 }, // heart
  { wide: 1.085, jaw: 1.08, noseWide: 1.16, mouth: 1.1, angle: 1.7, chinWide: 1.22 }, // broad
];
const CACHE = new WeakMap<Look, Face>();
/** The same seed always gives the same face. Everything is drawn independently of skin colour, except that iris follows colouring (atlas.ts). */
export function faceOf(l: Look): Face {
  const known = CACHE.get(l); if (known) return known;
  let n = l.face; if (n === undefined) { n = 7; for (const c of `${l.skin}${l.hair}${l.style}${l.beard}${l.build}`) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0; }
  const seed = n, u = (i: number) => hash((seed % 99991) * 0.7193 + i * 13.7 + (seed >>> 17) * 0.011), r = (i: number, lo: number, hi: number) => lo + (hi - lo) * u(i), pick = (i: number, k: number) => Math.min(k - 1, Math.floor(u(i) * k));
  const woman = l.silhouette === 'woman', s = SHAPES[woman ? [0, 1, 3, 4, 4, 0][pick(40, 6)]! : pick(40, SHAPES.length)]!, f = (k: keyof Face, i: number, spread: number, mid = 1) => (s[k] ?? mid) + r(i, -spread, spread);
  const F: Face = {
    wide: f('wide', 1, 0.035), jaw: Math.max(0.87, (f('jaw', 2, 0.055) + (l.build - 0.5) * 0.05) * (woman ? 0.93 : 1)), angle: f('angle', 3, 0.5) * (woman ? 0.25 : 1), chin: f('chin', 4, 0.35) * (woman ? 0.82 : 1), chinLong: f('chinLong', 5, 0.65, 0) * (woman ? 0.6 : 1) - (woman ? 0.3 : 0), chinWide: Math.max(0.74, f('chinWide', 6, 0.15) * (woman ? 0.88 : 1)),
    full: f('full', 7, 0.5, 0) + Math.max(0, l.build - 0.7) * 0.8, cheek: f('cheek', 8, 0.35), forehead: f('forehead', 9, 0.6, 0),
    nose: f('nose', 10, 0.25) * (woman ? 0.86 : 1), noseLong: f('noseLong', 11, 0.16), noseWide: f('noseWide', 12, 0.27, 1.05) * (woman ? 0.9 : 1), bridge: r(13, -1, 1), lips: woman ? r(14, 1.05, 1.8) : r(14, 0.5, 1.75), mouth: f('mouth', 15, 0.15),
    eyes: 1 + r(16, -0.09, 0.09), eyeSize: r(17, 0.86, 1.13) * (woman ? 1.07 : 1), tilt: r(18, -0.12, 0.14), open: r(19, 0.68, 1.15), fold: u(20) < 0.2 ? 0 : r(21, 0.5, 1.4), brow: r(22, 0.65, 1.35) * (woman ? 0.45 : 1), earSize: r(23, 0.82, 1.08) * (woman ? 0.92 : 1), earOut: r(24, -0.9, 0.2),
    browShape: pick(25, 3), browThick: r(26, 0.5, 1.9) * (woman ? 0.56 : 1), browGap: u(27) < 0.05 ? 1 : 0, iris: u(28), freckles: u(29) < 0.11 ? r(30, 0.6, 1) : 0, mole: u(31) < 0.13 ? 1 + pick(32, 5) : 0, scar: u(33) < (woman ? 0.03 : 0.08) ? 1 + pick(34, 4) : 0, dimple: u(35) < 0.16 ? 1 : 0,
    age: l.age ?? Math.round(19 + 16 * u(36) ** 1.6), under: r(37, -1, 1), line: r(38, -1, 1), peak: u(39) < 0.25 ? r(41, 0.5, 1) : 0, recess: r(42, 0, 1) * (woman ? 0.2 : 1),
    ...l.features,
  };
  CACHE.set(l, F); return F;
}

/** The plain head, to cut hats and hair for. */
export const NEUTRAL: Face = {
  wide: 1, jaw: 0.99, angle: 1, chin: 1, chinLong: 0, chinWide: 1, full: 0, cheek: 1, forehead: 0, nose: 1, noseLong: 1, noseWide: 1, bridge: 0, lips: 1, mouth: 1,
  eyes: 1, eyeSize: 1, tilt: 0.01, open: 1, fold: 1, brow: 1, earSize: 1, earOut: 0, browShape: 1, browThick: 1, browGap: 0, iris: 0.3, freckles: 0, mole: 0, scar: 0, dimple: 0, age: 25, under: 0, line: 0, peak: 0, recess: 0,
};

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

/** How far the nose and its wings sit lower than usual, in head heights. */
export const noseDrop = (F: Face): number => (F.noseLong - 1) * 0.16;

/** Relief of the face in millimetres towards the front, x beside the middle, h = height. */
function features(x: number, h: number, F: Face): number {
  const X = Math.abs(x), ex = EYE.x * 1000 * F.eyes, n = h + noseDrop(F) * G(h - 0.35, 0.09);
  let z = 4.6 * F.brow * G(X - 21, 17) * G(h - 0.583, 0.03) - 1.4 * G(x, 8) * G(h - 0.6, 0.03); // brow ridge
  z -= 9.4 * G(X - ex, 13.5) * G(h - EYE.f + 0.002, 0.045) + 3 * G(X - 15, 6) * G(h - 0.52, 0.035); // eye sockets, deepest beside the nose
  z += 3.6 * F.cheek * G(X - 47, 14) * G(h - 0.41, 0.065) - 2.6 * G(X - 44, 14) * G(h - 0.25, 0.07) * Math.max(0, 1 - F.full) * F.cheek; // cheekbone and the hollow below
  // Nose: bridge (hooked, straight or scooped), tip, wings.
  const along = track([[0.3, 0], [0.322, 7], [0.345, 20], [0.37, 25], [0.4, 22.5], [0.46, 15], [0.52, 8], [0.56, 3.5], [0.6, 0]], n) * F.nose + F.bridge * (F.bridge > 0 ? 5.5 : 4) * G(n - 0.455, 0.045);
  const half = track([[0.3, 13], [0.345, 12.5], [0.37, 10.5], [0.42, 8.6], [0.5, 7.4], [0.58, 11]], n) * (n < 0.42 ? F.noseWide : 0.5 + 0.5 * F.noseWide);
  z += along * Math.exp(-(Math.abs(x / half) ** 2.3));
  z += 7.5 * G(X - 12.2 * F.noseWide, 4.6) * G(n - 0.338, 0.021) - 4.2 * G(X - 6.6 * F.noseWide, 3.2) * G(n - 0.316, 0.0085);
  z -= 1.7 * G(X - 23 - (0.34 - h) * 58, 4.2) * sm(0.2, 0.25, h) * (1 - sm(0.33, 0.37, h)); // fold from the wing to the corner of the mouth
  // Mouth: the mound of the teeth, two lips, the line between them, the groove under the nose.
  const lip = 1 - sm(11 * F.mouth, 26 * F.mouth, X);
  z += 3.4 * G(x, 25) * G(h - 0.235, 0.072) + lip * F.lips * (3.4 * G(h - MOUTH - 0.0165, 0.0135) + 4.3 * G(h - MOUTH + 0.0215, 0.0155)) - 2.8 * lip * G(h - MOUTH, 0.006);
  z -= 0.9 * G(x, 3.4) * G(h - 0.284, 0.018) + 1.6 * G(X - 27 * F.mouth, 5) * G(h - MOUTH, 0.02) + 1.8 * F.dimple * G(X - 36, 3.5) * G(h - 0.25, 0.022);
  z -= 2.2 * G(x, 18) * G(h - 0.158, 0.02); z += 5.4 * F.chin * G(x, 16 * F.chinWide) * G(h - 0.075, 0.052); // chin
  return z;
}

/** A point on the bare skin. */
export function skull(a: number, f: number, F: Face): Vector3 {
  const A = Math.abs(a), s = Math.sin(a), c = Math.cos(a), front = c > 0;
  // The jaw rises from the chin to the ear, and everything above makes room for it.
  const rise = 0.185 * sm(0.62, 1.5, A) * (1 - 0.75 * sm(1.7, 2.5, A)) * (1 - sm(0, 0.44, f)), h = f + rise;
  const close = (f < 0.075 ? Math.sqrt(Math.max(0, 1 - (1 - f / 0.075) ** 2)) : 1) * crown(f);
  // Wide or narrow mostly at the cheekbones and below: hats and hair are cut for the crown.
  const jaw = (1 + (F.jaw - 1) * (1 - sm(0.2, 0.5, h))) * (1 + (F.wide - 1) * (0.25 + 0.75 * G(h - 0.35, 0.22))) * (1 + (F.chinWide - 1) * 0.5 * (1 - sm(0.04, 0.24, h)));
  const e = (v: number) => Math.sign(v) * Math.abs(v) ** SQUARE;
  const X = track(WIDTH, h) * jaw * close * e(s);
  let Z = front ? track(FRONT, h) * close * e(c) : -track(BACK, h) * close * e(-c);
  let out = 3 * F.angle * G(A - 1.18, 0.24) * G(h - 0.215, 0.07) - 2.6 * G(A - 0.98, 0.3) * G(h - 0.61, 0.09) + 3.6 * F.full * G(A - 0.85, 0.35) * G(h - 0.3, 0.09); // angle of the jaw, temples, cheeks
  if (front) { const k = sm(0.05, 0.4, c) * (f < 0.03 ? f / 0.03 : 1); Z += (features(X, h, F) + 2 * F.forehead * G(h - 0.68, 0.09)) * k; } else out *= 0.4;
  const y = (f < 0.075 ? 0.075 * (f / 0.075) ** 2 + 0.05 * (1 - f / 0.075) ** 2 : f) - 0.036 * F.chinLong * (1 - sm(0.02, MOUTH - 0.01, f)) * (1 - sm(0.8, 1.5, A));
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

/** Height of the hairline: forehead with temple recession, sideburn in front of the ear, nape behind. */
function hairline(l: Look, a: number): number {
  const s = Math.abs(a), F = faceOf(l);
  const base = s < 0.55 ? 0.785 - 0.02 * Math.cos(s * 5) : s < 0.95 ? 0.801 - (s - 0.55) * 0.3 : s < 1.3 ? 0.681 - (s - 0.95) * 0.75 : s < 1.75 ? 0.5 + (s - 1.3) * 0.25 : 0.6 - (s - 1.75) * 0.32;
  const front = 1 - sm(0.8, 1.15, s), temple = G(s - 0.62, 0.22);
  let line = base + front * (0.018 * F.line - 0.04 * F.peak * G(a, 0.13)) + 0.035 * F.recess * temple;
  // Styles that change where the hair starts.
  if (l.style === 'receding') line += front * (0.05 + 0.06 * temple);
  if (l.style === 'slick') line += 0.03 * temple;
  if (l.style === 'bowl' || l.style === 'bob') line += (Math.min(line, 0.672 + 0.008 * Math.abs(Math.sin(a * 13))) - line) * (1 - sm(0.75, 1.1, s));
  if (l.style === 'curtain') line += (0.665 + 0.15 * (1 - sm(0, 0.42, s)) - line) * (1 - sm(0.75, 1.05, s));
  if (l.style === 'messy') line += (0.735 + 0.03 * Math.sin(a * 17) * Math.sin(a * 7 + 1) - line) * (1 - sm(0.5, 0.9, s));
  return line;
}
/** Which side a parting or a swept lock is on: 1 or -1. */
export const partSide = (l: Look): number => (faceOf(l).under > 0 ? 1 : -1);
/** 0..1 how much of a cornrow lies here: braids run from the forehead back. */
const row = (a: number, f: number): number => 0.5 + 0.5 * Math.cos((Math.sin(a) * Math.sqrt(Math.max(0, 1 - (2 * f - 1.05) ** 2)) * 74 / 13) * Math.PI * 2);

/** 0..1 hair coverage at azimuth a and height f. Shared by paint, geometry and the loose strands. */
export function hairMask(l: Look, a: number, f: number): number {
  const line = hairline(l, a);
  let m = sm(line - 0.014, line + 0.035, f + 0.008 * Math.sin(a * 23) * Math.sin(a * 9));
  if (m <= 0) return 0;
  const S = l.style, x = Math.sin(a) * 62;
  if (S === 'fade' || S === 'quiff') m *= 0.25 + 0.75 * sm(0.6, 0.86, f);
  if (S === 'mohawk') m *= Math.max(0.12, 1 - sm(0.028, 0.045, Math.abs(Math.sin(a)) * Math.sqrt(Math.max(0, 1 - (2 * f - 1.05) ** 2)) * 0.075) * 0.88);
  if (S === 'undercut') m *= 0.38 + 0.62 * sm(0.75, 0.8, f);
  if (S === 'buzz') m *= 0.62;
  if (S === 'receding') m *= 1 - 0.45 * sm(0.82, 0.97, f) * sm(-0.6, 0.6, Math.cos(a));
  if (S === 'sidePart') m *= 1 - 0.85 * G(x - 25 * partSide(l), 3) * sm(0.74, 0.82, f) * (Math.cos(a) > -0.2 ? 1 : 0);
  if (S === 'curtain') m *= 1 - 0.6 * G(x, 2.6) * sm(0.8, 0.86, f) * (Math.cos(a) > 0 ? 1 : 0);
  if (S === 'cornrows') m *= 0.22 + 0.78 * sm(0.18, 0.62, row(a, f));
  return m;
}
export const beardStyleOf = (l: Look): BeardStyle => l.beardStyle ?? (l.beard < 0.3 ? 'stubble' : 'full');
export const beardMask = (a: number, f: number, style: BeardStyle = 'full'): number => {
  const s = Math.abs(a), X = Math.sin(s) * 62;
  // Moustache under the nose, bare lips, chin and jaw up to the sideburns; cheeks thin out upwards.
  const top = s < 0.42 ? 0.302 : 0.272 + (s - 0.42) * 0.12, lips = sm(0.75, 1.15, Math.hypot(X / 25, (f - MOUTH) / 0.036)), under = 1 - 0.75 * G(X, 9) * G(f - 0.175, 0.012);
  const full = sm(top, top - 0.045, f) * lips * under * (1 - sm(1.42, 1.7, s));
  if (style === 'full' || style === 'stubble') return full;
  const stache = (1 - sm(25, 33, X)) * sm(MOUTH + 0.008, MOUTH + 0.022, f) * sm(0.312, 0.29, f) * (s < 1 ? 1 : 0);
  if (style === 'moustache') return stache;
  if (style === 'goatee') return Math.max(stache * (1 - sm(20, 27, X)), full * (1 - sm(19, 28, X)) * sm(0.2, 0.17, f), full * G(X - 25, 5) * sm(0.28, 0.25, f));
  if (style === 'strap') return full * sm(0.14, 0.09, f - 0.2 * sm(0.75, 1.45, s));
  return full * sm(0.62, 0.85, s); // chops: down the cheeks, chin shaved
};

/** Length of the hair in metres. `hat`: pressed flat under something. */
export function hairLift(l: Look, a: number, f: number, hat = false): number {
  const m = hairMask(l, a, f); if (m <= 0 || l.style === 'shaved') return 0;
  const top = sm(0.62, 0.93, f), front = Math.max(0, Math.cos(a)), noise = Math.sin(a * 13 + f * 31) * Math.sin(f * 47 + a * 5);
  let t: number;
  switch (l.style) {
    case 'curly': t = 0.021 + 0.011 * top + 0.004 * noise; break;
    case 'long': t = 0.014 + 0.005 * top; break;
    case 'mohawk': t = 0.001 + 0.03 * sm(0.3, 0.9, m) * (0.75 + 0.25 * front); break;
    case 'fade': t = 0.0012 + 0.0135 * sm(0.68, 0.92, f) * (0.85 + 0.25 * front); break;
    case 'buzz': t = 0.0025; break;
    case 'sidePart': { const over = sm(-0.25, 0.25, Math.sin(a) * partSide(l) - 0.38); t = 0.004 + top * (0.019 - 0.012 * over) * (0.85 + 0.3 * front); break; }
    case 'slick': t = 0.004 + 0.009 * top * (0.9 + 0.3 * front); break;
    case 'quiff': t = 0.0015 + 0.011 * sm(0.7, 0.9, f) + 0.036 * G(a, 0.7) * G(f - 0.85, 0.085); break;
    case 'curtain': t = 0.008 + 0.01 * top + 0.012 * G(Math.abs(a) - 0.6, 0.35) * G(f - 0.74, 0.09); break;
    case 'bowl': t = 0.016 + 0.005 * top; break;
    case 'messy': t = 0.008 + 0.013 * top + 0.011 * Math.abs(Math.sin(a * 7 + f * 17) * Math.sin(f * 29 - a * 3)); break;
    case 'afro': { const edge = hairline(l, a); t = (0.032 + 0.024 * top + 0.002 * noise) * (0.2 + 0.8 * sm(edge, edge + 0.16, f)); break; }
    case 'cornrows': t = 0.0012 + 0.0065 * row(a, f); break;
    case 'locs': t = 0.012 + 0.008 * top + 0.004 * noise; break;
    case 'bun': t = 0.0055 + 0.003 * top; break;
    case 'undercut': t = 0.0018 + sm(0.75, 0.81, f) * (0.016 + 0.01 * G(Math.sin(a) + 0.5 * partSide(l), 0.6)); break;
    case 'receding': t = 0.005 + 0.003 * top; break;
    case 'mullet': t = 0.006 + 0.012 * top + 0.007 * (1 - front) * (1 - top); break;
    case 'bob': t = 0.017 + 0.008 * top; break;
    default: t = 0.0055 + 0.0085 * top * (0.8 + 0.45 * front);
  }
  return (hat ? Math.min(t * 0.55, 0.0065) : t) * m;
}
/** Second colour of the hair here: dyed tips or a streak, and grey temples with age. */
export function hairTone(l: Look, a: number, f: number): readonly [color: string, amount: number] {
  const d = l.dye;
  if (d?.kind === 'tips') return [d.color, sm(0.8, 0.9, f + 0.02 * Math.sin(a * 11))];
  if (d?.kind === 'streak') return [d.color, G(Math.sin(a) * 62 - 22 * partSide(l), 9) * sm(0.7, 0.78, f) * (Math.cos(a) > 0 ? 1 : 0)];
  const old = clamp((faceOf(l).age - 40) / 14, 0, 1);
  return ['#b9b6b1', old * (0.25 + 0.75 * G(Math.abs(a) - 1.15, 0.5)) * (1 - 0.6 * sm(0.8, 0.9, f))];
}
