import { CatmullRomCurve3, Color, Vector3 } from 'three';
import type { GearKind } from '../../core/cards/art';
import { track, type Key } from '../../core/mathx';
import { skull, type Face } from '../face';
import { ramp, type Forge, type Put, type V3 } from './forge';
import { H, type Make } from './hats';

const HB = 'head' as const, SIDES = [1, -1] as const;
/** The head that the hair is cut for; faces differ only below the line of the fringe. */
const FACE: Face = { nose: 1, noseWide: 1, jaw: 0.99, lips: 1, brow: 1, cheek: 1, chin: 1, eyes: 1 };
/** How far back the hair has to hang to clear neck, shoulders and shirt, by height. */
const BACK: Key[] = [[1.3, -0.158], [1.48, -0.156], [1.54, -0.13], [1.6, -0.08], [1.68, 0.01], [1.8, 0.1]];

/** Height of the hairline, 0 = chin, 1 = crown, around the head (a = 0 is the face). */
function hairline(a: number, make: string): number {
  const s = Math.abs(a), jag = 0.011 * Math.abs(Math.sin(a * 11));
  const front = make === 'bob' || make === 'twin' ? 0.668 + jag : make === 'bun' ? 0.8 - 0.14 * ramp(0.05, 0.75, s) : make === 'mane' ? 0.755 - 2 * jag : 0.675 + 0.14 * ramp(-0.35, 0.45, a) * (1 - ramp(0.45, 0.8, s)) + jag * 0.5;
  return s < 0.6 ? front : track([[0.6, front], [0.95, 0.58], [1.25, 0.4], [1.8, 0.27], [3.15, 0.2]], s);
}

/** The volume of hair over the skull. Under a hat it lies flat on the crown. */
function cap(f: Forge, a: string, light: string, make: string, thick: number): void {
  const at = (u: number, v: number): V3 => {
    const az = (u - 0.5) * Math.PI * 2, edge = hairline(az, make), h = 0.9995 - (0.9995 - edge) * v, p = skull(az, h, FACE);
    const flat = f.hatted ? ramp(0.45, 0.66, h) : 0, t = (thick * (1 - flat) + 0.0095 * flat) * (1 - 0.7 * ramp(0.82, 1, v)) + 0.0025 + 0.0014 * Math.sin(az * 29 + h * 5) * (1 - flat);
    const n = new Vector3(p.x, (p.y - 1.73) * 1.1, p.z - 0.008).normalize();
    return [p.x + n.x * t, p.y + n.y * t, p.z + n.z * t];
  };
  f.add(HB, f.sheet(f.fine ? 16 : 10, f.fine ? 56 : 40, at), a, { to: [light, (p) => Math.exp(-(((p.y - 1.805 - 0.006 * Math.sin(p.x * 190)) / 0.011) ** 2)) * 0.8 + (Math.sin(Math.atan2(p.x, p.z) * 23 + p.y * 30) > 0.55 ? 0.3 : 0)] });
}

/** Hair that hangs from the sides and back of the head down to `low`. */
function fall(f: Forge, a: string, light: string, low: number, from: number, wide: number, short: boolean): void {
  const top = 1.772, back = (y: number) => track(BACK, y) - (f.caped ? 0.018 * ramp(1.6, 1.52, y) : 0);
  const at = (u: number, v: number, inset: number): V3 => {
    const s = (u - 0.5) * 2, tip = v ** 4 * 0.022 * Math.abs(Math.sin(s * 17)), y = top + (low + tip - top) * v;
    // The sides draw back behind the shoulders on the way down.
    const open = short ? from : from + (2.35 - from) * ramp(1.66, 1.47, y), az = Math.PI + s * (Math.PI - open);
    const swell = short ? 1 - 0.12 * ramp(0.75, 1, v) : 1 - 0.14 * ramp(1.46, low, y), ridge = 0.0045 * Math.sin(s * 25);
    const r = (track([[1.35, 0.116], [1.5, 0.122], [1.6, 0.106], [1.68, 0.098], [1.74, 0.092], [1.78, 0.07]], y) * wide + ridge - inset) * swell;
    const x = Math.sin(az) * r * 1.04; let z = 0.002 + Math.cos(az) * r * 1.12;
    if (!short) z = Math.min(z, back(y) + Math.abs(x) * 0.22 + ridge - inset * 0.6);
    return [x, y, z];
  };
  const o: Put = { loose: (p) => (short ? ramp(1.68, 1.58, p.y) * 0.5 : ramp(1.64, low, p.y) * 1.5), ...(short ? {} : { also: ['chest', (p: { y: number }) => ramp(1.62, 1.48, p.y) * 0.85] as const }) };
  f.add(HB, f.sheet(f.fine ? 16 : 11, f.fine ? 34 : 30, (u, v) => at(u, v, 0)), a, { ...o, to: [light, (p) => (Math.sin(Math.atan2(p.x, p.z) * 31) > 0.6 ? 0.45 : 0)] });
  if (f.fine) f.add(HB, f.sheet(10, 22, (u, v) => at(u, v * 0.94, 0.011)), a, o);
  for (const u of [0, 1]) { const pts = [0, 0.25, 0.5, 0.75, 1].map((v) => at(u, v, 0.006)); f.add(HB, f.horn(pts, [0.008, 0.017, 0.017, 0.013, 0.002], 8, 14), a, o); }
}

/** A tapered lock through points given from the middle of the head. */
const lock = (f: Forge, pts: readonly V3[], radii: readonly number[], col: string, o: Put = {}, k = 9, steps = 12) => f.add(HB, f.horn(pts.map((p) => H(...p)), radii, k, steps), col, o);
const bow = (f: Forge, at: V3, col: string, o: Put = {}) => { f.add(HB, f.ball(0.012, 10), col, { ...o, at: H(...at) }); for (const s of SIDES) f.add(HB, f.cone(0.019, 0.042, 8), col, { ...o, at: H(at[0] + s * 0.024, at[1] + 0.004, at[2]), turn: [0, 0, s * (Math.PI / 2 + 0.2)], scale: [1, 1, 0.45] }); };
/** A flat, arched lock that lies on whatever it runs over: points in the coordinates of the body, half widths along them. */
function ribbon(f: Forge, pts: readonly V3[], widths: readonly number[], col: string, light: string, o: Put = {}): void {
  const way = new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), N = widths.length - 1;
  const width = (v: number) => { const i = Math.min(N - 1, Math.floor(v * N)); return widths[i]! + (widths[i + 1]! - widths[i]!) * (v * N - i); };
  for (const depth of f.fine ? [1, -0.15] : [1]) f.add(HB, f.sheet(12, 6, (u, v) => {
    const s = (u - 0.5) * 2, p = way.getPoint(v), t = way.getTangent(v), out = new Vector3(p.x, 0, p.z - 0.008).normalize(), side = new Vector3().crossVectors(t, out).normalize(), w = width(v);
    p.addScaledVector(side, s * w).addScaledVector(out, depth * (1 - s * s) * Math.min(0.016, w * 0.7) - s * s * w * 0.15);
    return [p.x, p.y, p.z];
  }), col, { ...o, to: [light, (p) => (Math.sin(p.x * 420 + p.y * 40) > 0.75 ? 0.35 : 0)] });
}
/** Locks beside the face: `long` = how far they run over the chest, 0 = they end at the chin. */
const frame = (f: Forge, a: string, light: string, long: number) => {
  for (const s of SIDES) {
    const head: V3[] = [f.hatted ? H(s * 0.07, 0.052, 0.04) : H(s * 0.058, 0.094, 0.05), H(s * 0.084, f.hatted ? 0.026 : 0.045, 0.047), H(s * 0.086, -0.035, 0.035), H(s * 0.077, -0.105, 0.04)];
    // The shirt number is on the left of the chest: the lock on that side stops short of it.
    const reach = s > 0 ? Math.min(long, 0.05) : long;
    if (!long) ribbon(f, head, [0.012, 0.022, 0.016, 0.001], a, light);
    else ribbon(f, [...head, [s * 0.09, 1.55, 0.074], [s * 0.108, 1.49, 0.117], [s * 0.106, 1.49 - reach * 0.6, 0.14], [s * 0.096, 1.49 - reach, 0.15]], [0.012, 0.024, 0.024, 0.024, 0.028, 0.03, 0.022, 0.001], a, light, { loose: (p) => ramp(1.54, 1.38, p.y) * 0.9, also: ['chest', (p) => ramp(1.62, 1.52, p.y)] });
  }
};
/** One lock swept across the forehead. */
const sweep = (f: Forge, a: string) => { if (!f.hatted) lock(f, [[0.035, 0.11, 0.075], [-0.012, 0.094, 0.103], [-0.056, 0.064, 0.096], [-0.08, 0.02, 0.072]], [0.006, 0.016, 0.012, 0.001], a); };

function longHair(f: Forge, a: string, b: string, make: string): void {
  // Keep the original costume variants unchanged. Athletic styles use simple
  // ties without decorative bows or pins, suitable for the pitch.
  const sport = make.startsWith('sport');
  if (sport) make = make.slice(5).toLowerCase();
  const light = `#${new Color(a).lerp(new Color('#ffffff'), 0.22).getHexString()}`, low = f.hatted;
  cap(f, a, light, make, make === 'mane' ? 0.03 : make === 'bob' ? 0.024 : 0.019);
  if (make === 'bob') { fall(f, a, light, 1.6, 0.98, 1.08, true); if (!low && !sport) bow(f, [-0.084, 0.082, 0.052], b); return; }
  if (make === 'mane') {
    // From far away the locks alone carry the shape.
    if (f.fine) { fall(f, a, light, 1.47, 1.2, 1.18, false); frame(f, a, light, 0.04); }
    // Wild locks that stand off and whip backwards.
    for (let i = 0, n = f.fine ? 44 : 18; i < n; i++) {
      const t = i * 2.39996, u = (i + 0.5) / n, y = 0.12 - u * 0.19, az = Math.PI + Math.sin(t) * (y > 0.06 ? 2.5 : 1.95), r = y > 0.09 ? 0.066 : 0.092, x = Math.sin(az) * r, z = Math.cos(az) * r * 1.1 - 0.008;
      if (low && y > 0.015) continue;
      const len = 0.075 + 0.05 * Math.abs(Math.sin(i * 1.7));
      lock(f, [[x * 0.85, y, z * 0.85], [x * 1.45, y + 0.02 - u * 0.02, z * 1.35 - 0.025], [x * 1.5 + Math.sin(az) * len * 0.5, y + 0.05 - u * len * 1.5, z * 1.45 - len * 0.75]], [0.028, 0.021, 0.001], i % 5 === 2 ? b : a, { loose: 0.9 }, 7, 8);
    }
    for (const s of SIDES) lock(f, [[s * 0.03, 0.105, 0.07], [s * 0.075, 0.125, 0.1], [s * 0.12, 0.085, 0.095], [s * 0.14, 0.03, 0.06]], [0.017, 0.019, 0.011, 0.001], a);
    return;
  }
  if (make === 'pony') {
    const tie: V3 = low ? [-0.03, 0.014, -0.115] : [-0.028, 0.098, -0.1];
    lock(f, [tie, low ? [-0.085, 0.022, -0.165] : [-0.075, 0.15, -0.15], [-0.14, 0.05, -0.145], [-0.158, -0.065, -0.11], [-0.138, -0.17, -0.09]], [0.026, 0.046, 0.044, 0.03, 0.001], a, { loose: (p) => ramp(-0.12, -0.16, p.z) * 0.4 + ramp(1.72, 1.55, p.y) * 1.3 }, 12, 20);
    if (sport) f.add(HB, f.ball(0.026, 12), b, { at: H(...tie), scale: [0.7,0.75,0.75] }); else bow(f, [tie[0] - 0.012, tie[1] + 0.012, tie[2] - 0.016], b); frame(f, a, light, 0); sweep(f, a); return;
  }
  if (make === 'twin') {
    for (const s of SIDES) {
      const y = low ? 0.022 : 0.072;
      lock(f, [[s * 0.08, y, -0.045], [s * 0.138, y + 0.012, -0.05], [s * 0.162, -0.052, -0.03], [s * 0.148, -0.12, -0.012], [s * 0.166, -0.172, 0.004]], [0.022, 0.038, 0.035, 0.022, 0.001], a, { loose: (p) => ramp(1.74, 1.55, p.y) * 1.2 }, 11, 18);
      bow(f, [s * 0.112, y + 0.022, -0.03], b);
    }
    frame(f, a, light, 0); return;
  }
  if (make === 'bun') {
    const at: V3 = low ? [0, -0.012, -0.128] : [0, 0.118, -0.078];
    f.add(HB, f.ball(0.056, 24), a, { at: H(...at), scale: [1.05, 0.92, 1], to: [light, (p) => (Math.sin((p.y * 2 + Math.atan2(p.x, p.z + 0.07) * 0.05) * 260) > 0.6 ? 0.6 : 0)] });
    f.add(HB, f.ring(0.042, 0.009, 24), b, { at: H(at[0], at[1] - 0.026, at[2] + 0.014), turn: [Math.PI / 2 - 0.55, 0, 0] });
    if (!low && !sport) { f.add(HB, f.tube(0.0032, 0.0032, 0.17, 7), '#f0c14b', { at: H(0.004, at[1] + 0.012, at[2]), turn: [0.25, 0, 1.15], mat: 'metal' }); f.add(HB, f.ball(0.012, 10), b, { at: H(-0.074, at[1] + 0.046, at[2] - 0.008) }); }
    frame(f, a, light, 0); return;
  }
  if (make === 'braid') {
    // Over one shoulder, where it can be seen: beads that cross from side to side.
    const way = new CatmullRomCurve3([[-0.05, 1.7, -0.085], [-0.098, 1.62, -0.035], [-0.112, 1.545, 0.05], [-0.108, 1.48, 0.128], [-0.098, 1.41, 0.158], [-0.092, 1.34, 0.166]].map((p) => new Vector3(...(p as [number, number, number]))));
    const soft: Put = { loose: (p) => ramp(1.5, 1.32, p.y) * 0.8, also: ['chest', (p) => ramp(1.66, 1.54, p.y)] };
    for (let i = 0; i < 16; i++) { const u = i / 15, p = way.getPoint(u), s = i % 2 ? 1 : -1, k = 1 - 0.38 * u; f.add(HB, f.ball(0.025 * k, 12), a, { ...soft, at: [p.x + s * 0.01 * k, p.y, p.z], scale: [0.95, 1.3, 0.85], turn: [0, 0, s * 0.6], to: [light, (q) => (q.x - p.x) * s > 0.016 * k ? 0.7 : 0] }); }
    f.add(HB, f.ring(0.015, 0.0075, 16), b, { ...soft, at: [-0.091, 1.322, 0.167], turn: [Math.PI / 2 - 0.15, 0, 0] }); f.add(HB, f.cone(0.02, 0.058, 10), a, { ...soft, at: [-0.089, 1.288, 0.166], turn: [Math.PI, 0, 0] });
    frame(f, a, light, 0); sweep(f, a); return;
  }
  fall(f, a, light, 1.37, 1.2, 1.04, false); frame(f, a, light, 0.13); sweep(f, a);
  if (!low) bow(f, [-0.092, 0.07, 0.036], b);
}

export const HAIR: Partial<Record<GearKind, Make>> = { longHair };
