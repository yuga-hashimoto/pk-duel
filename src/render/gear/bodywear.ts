import type { GearKind } from '../../core/cards/art';
import type { BoneName } from '../../core/types';
import { ramp, type Forge, type V3 } from './forge';
import { H, type Make } from './hats';

const swing = (y0: number, y1: number, k: number) => (p: { y: number }) => ramp(y0, y1, p.y) * k;

/** One of the three commas of a tomoe: a round head near the middle, a tail that runs out along the rim. */
function comma(from: number): [number, number][] {
  const head = 0.0135, r0 = 0.0185, out: [number, number][] = [], at = (t: number, r: number): [number, number] => [Math.sin(from + t) * r, Math.cos(from + t) * r];
  const [cx, cy] = at(0, r0); for (let i = 0; i <= 9; i++) { const a = -Math.PI * (i / 9); out.push([cx + Math.sin(from + a) * head, cy + Math.cos(from + a) * head]); }
  const edge = (u: number, side: number) => at(u * 1.75, r0 + 0.0195 * u + side * head * (1 - u) ** 0.85);
  for (let i = 1; i < 9; i++) out.push(edge(i / 9, -1)); for (let i = 9; i > 0; i--) out.push(edge(i / 9, 1));
  return out;
}

function cape(f: Forge, a: string, b: string): void {
  const W = (v: number) => 0.2 + 0.13 * v, at = (u: number, v: number, off: number): V3 => { const s = (u - 0.5) * 2, fold = Math.sin(u * 22) * 0.014 * v; return [s * W(v), 1.51 - v * 0.98 - Math.abs(s) * 0.012, -0.115 - 0.13 * ramp(0, 1, v) + (1 - s * s) * -0.03 + Math.abs(s) ** 3 * 0.07 * (1 - v * 0.6) + fold - off]; };
  const o = { loose: swing(1.42, 0.55, 2.6), also: ['hips', (p: { y: number }) => ramp(1.35, 1.0, p.y)] as const };
  f.add('chest', f.sheet(22, 20, (u, v) => at(u, v, 0.004)), a, { ...o, to: [b, (p) => (p.y < 0.6 ? 1 : 0)] }); f.add('chest', f.sheet(22, 20, (u, v) => at(u, v, -0.004)), b, o);
  for (const s of [1, -1]) f.add('chest', f.ball(0.02, 14), b, { at: [s * 0.135, 1.512, 0.06], scale: [1, 1, 0.5], mat: 'metal' });
  f.add('chest', f.horn([[-0.135, 1.51, 0.066], [0, 1.468, 0.118], [0.135, 1.51, 0.066]], [0.005, 0.005, 0.005], 6, 14), b, { mat: 'metal' });
}

/** Shoulder pieces in several makes. They ride on the upper arm so that they follow a raised hand. */
function shoulders(f: Forge, a: string, b: string, make: string): void {
  if (make === 'collar') {
    for (let i = 0; i < 3; i++) f.add('chest', f.sheet(3, 40, (u, v) => { const t = u * Math.PI * 2, r = 0.088 + (i + v) * 0.036, s = Math.sin(t); return [s * r * 1.42, 1.562 - (i + v) * 0.019 - Math.abs(s) * 0.012 * i, 0.002 + Math.cos(t) * r * (1.02 + 0.06 * i)]; }), i === 1 ? b : a, { mat: 'metal', to: [i === 1 ? a : b, (p) => (Math.sin(Math.atan2(p.x, p.z) * 28) > 0.55 ? 1 : 0)] });
    return;
  }
  if (make === 'rope') { // the sacred rope of a grand champion
    f.add('hips', f.ring(0.185, 0.034, 34), a, { at: [0, 1.03, -0.008], turn: [Math.PI / 2, 0, 0], scale: [1.2, 1, 1] }); for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI * 2; f.add('hips', f.horn([[Math.sin(t) * 0.255, 0.999, Math.cos(t) * 0.216 - 0.008], [Math.sin(t + 0.12) * 0.268, 1.03, Math.cos(t + 0.12) * 0.23 - 0.008], [Math.sin(t + 0.24) * 0.255, 1.062, Math.cos(t + 0.24) * 0.216 - 0.008]], [0.004, 0.008, 0.004], 6, 5), '#d8cba6'); }
    for (let i = -1; i <= 1; i++) f.add('hips', f.plate([[-0.012, 0], [0.026, -0.03], [0, -0.055], [0.03, -0.09], [-0.006, -0.13], [-0.03, -0.09], [-0.012, -0.055], [-0.034, -0.03]], 0.003, 0), '#ffffff', { at: [i * 0.085, 1.0, 0.236], loose: 0.6 });
    return;
  }
  if (make === 'shell') { // a turtle shell on the back
    f.add('chest', f.ball(0.2, 26), a, { at: [0, 1.3, -0.12], scale: [0.95, 1.2, 0.5], to: [b, (p) => { const u = p.x * 13, v = p.y * 13; return Math.min(Math.abs(Math.sin(u)), Math.abs(Math.sin(v + (Math.floor(u / Math.PI) % 2) * 1.5))) < 0.24 ? 0 : 1; }], also: ['spine', (p) => ramp(1.25, 1.1, p.y) * 0.5] });
    f.add('chest', f.ring(0.196, 0.018, 30), b, { at: [0, 1.3, -0.118], scale: [0.97, 1.22, 1], also: ['spine', (p) => ramp(1.25, 1.1, p.y) * 0.5] }); return;
  }
  for (const s of [1, -1]) {
    const up = (s > 0 ? 'upperArmL' : 'upperArmR') as BoneName, x = (v: number) => s * v, half = ['chest', (p: { x: number }) => ramp(0.2, 0.12, Math.abs(p.x)) * 0.6] as const;
    if (make === 'lames') for (let i = 0; i < 5; i++) f.add(up, f.sheet(2, 12, (u, v) => { const t = (u - 0.5) * 2.5; return [x(0.15 + (i + v) * 0.043), 1.42 + Math.cos(t) * (0.098 + 0.012 * (i % 2)) - i * 0.004, Math.sin(t) * (0.108 + 0.008 * i)]; }), i % 2 ? b : a, { mat: i % 2 ? 'matte' : 'metal', also: half });
    if (make === 'plate') { f.add(up, f.dome(0.108, 0.55), a, { at: [x(0.165), 1.425, 0], scale: [1, 0.92, 1.06], turn: [0, 0, s * -0.35], mat: 'metal', also: half }); f.add(up, f.ring(0.103, 0.0075, 26), b, { at: [x(0.178), 1.424, 0], turn: [Math.PI / 2, s * 0.35, 0], scale: [1, 1.06, 1], mat: 'metal', also: half }); f.add(up, f.sheet(3, 14, (u, v) => { const t = (u - 0.5) * 2.6; return [x(0.235 + v * 0.07), 1.42 + Math.cos(t) * (0.094 - v * 0.012), Math.sin(t) * 0.1]; }), a, { mat: 'metal' }); }
    if (make === 'mech') { f.add(up, f.box(0.13, 0.09, 0.17), a, { at: [x(0.175), 1.485, 0], turn: [0, 0, s * -0.22], mat: 'metal', also: half }); f.add(up, f.box(0.135, 0.018, 0.175), b, { at: [x(0.177), 1.478, 0], turn: [0, 0, s * -0.22], mat: 'glow', also: half }); f.add(up, f.box(0.075, 0.05, 0.12), a, { at: [x(0.262), 1.475, 0], turn: [0, 0, s * -0.5], mat: 'metal' }); f.add('chest', f.tube(0.024, 0.03, 0.09, 14), a, { at: [x(0.085), 1.5, -0.14], turn: [-0.5, 0, 0], mat: 'metal' }); f.add('chest', f.tube(0.017, 0.017, 0.092, 12), b, { at: [x(0.085), 1.501, -0.141], turn: [-0.5, 0, 0], mat: 'glow' }); if (s > 0) { f.add('chest', f.plate([[-0.05, 0.02], [0.05, 0.02], [0.03, -0.035], [0, -0.05], [-0.03, -0.035]], 0.014), a, { at: [0, 1.405, 0.142], turn: [-0.08, 0, 0], mat: 'metal' }); f.add('chest', f.ball(0.015, 14), b, { at: [0, 1.396, 0.154], scale: [1, 1, 0.5], mat: 'glow' }); } }
    if (make === 'rock') { for (let i = 0; i < 4; i++) f.add(up, f.rock(0.078 - i * 0.009, i * 7 + (s > 0 ? 1 : 5)), a, { at: [x(0.14 + i * 0.045), 1.475 + (i % 2) * 0.026 - i * 0.008, (i % 2 ? 0.045 : -0.035)], to: [b, (p) => ramp(1.505, 1.53, p.y)], also: half }); f.add(s > 0 ? 'foreArmL' : 'foreArmR', f.rock(0.066, s + 9), a, { at: [x(0.61), 1.42, 0], scale: [1.4, 1, 1] }); }
    if (make === 'fur') { for (let i = 0; i < 9; i++) { const t = (i / 8 - 0.5) * 2.6; f.add(up, f.horn([[x(0.12), 1.42 + Math.cos(t) * 0.08, Math.sin(t) * 0.09], [x(0.19), 1.42 + Math.cos(t) * 0.12, Math.sin(t) * 0.13], [x(0.27), 1.4 + Math.cos(t) * 0.1, Math.sin(t) * 0.12]], [0.036, 0.034, 0.002], 8, 8), i % 2 ? a : b, { mat: 'fur', also: half }); } }
    if (make === 'spikes') { f.add(up, f.dome(0.1, 0.55), a, { at: [x(0.165), 1.425, 0], turn: [0, 0, s * -0.35], mat: 'metal', also: half }); for (let i = -1; i <= 1; i++) f.add(up, f.cone(0.017, 0.1, 8), b, { at: [x(0.2 + 0.02 * (1 - Math.abs(i))), 1.53 - Math.abs(i) * 0.02, i * 0.062], turn: [i * 0.5, 0, s * -0.55], mat: 'glow', also: half }); }
  }
  if (make === 'spikes') { f.add('neck', f.ring(0.082, 0.014, 26), a, { at: [0, 1.56, -0.004], turn: [Math.PI / 2, 0, 0], mat: 'metal' }); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; f.add('neck', f.cone(0.008, 0.035, 7), '#d8d3e2', { at: [Math.sin(t) * 0.103, 1.56, Math.cos(t) * 0.103 - 0.004], turn: [Math.PI / 2, 0, -t], mat: 'metal' }); } }
}

/** Extra arms that follow the real ones halfway, so the whole fan moves with every dive. */
function manyArms(f: Forge, a: string, b: string, kind: string): void {
  const tent = kind === 'tentacles', n = tent ? 3 : 2;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const arm = (s > 0 ? 'upperArmL' : 'upperArmR') as BoneName, up = tent ? 0.1 - i * 0.32 : i === 0 ? 0.42 : -0.34, z = -0.1 - i * 0.02, x = (v: number) => s * v;
    const p: V3[] = tent ? [[x(0.1), 1.36 - i * 0.07, z], [x(0.32), 1.36 + up * 0.7, z - 0.07], [x(0.55), 1.33 + up * 1.05, z - 0.03], [x(0.72), 1.42 + up * 1.2, z + 0.02], [x(0.78), 1.52 + up * 1.2, z + 0.03]] : [[x(0.11), 1.41, z], [x(0.36), 1.41 + up * 0.5, z - 0.07], [x(0.4 + i * 0.05), 1.42 + up * 0.55, z - 0.07], [x(0.6), 1.42 + up * 1.35, z + 0.02]];
    const also = ['chest', (q: { x: number }) => 1 - ramp(0.08, 0.5, Math.abs(q.x)) * 0.55] as const;
    f.add(arm, f.horn(p, tent ? [0.052, 0.046, 0.036, 0.022, 0.004] : [0.05, 0.043, 0.042, 0.027], 12, 22), a, { also, ...(tent ? { loose: (q) => ramp(0.4, 0.8, Math.abs(q.x)) * 1.4, to: [b, (q) => (Math.sin(Math.abs(q.x) * 95) > 0.35 && q.z > z - 0.02 ? 0.85 : 0)] } : {}) });
    if (tent) continue;
    const e = p[3]!; f.add(arm, f.tube(0.036, 0.033, 0.03, 14), b, { at: [e[0] * 0.965, e[1] - up * 0.09, e[2] - 0.006], turn: [0, 0, s * (up > 0 ? -0.75 : -2.3)], mat: 'metal', also });
    f.add(arm, f.ball(0.036, 14), a, { at: [e[0] + x(0.028), e[1] + up * 0.11, e[2] + 0.004], scale: [1, 1.15, 0.55], also }); for (let k = 0; k < 4; k++) f.add(arm, f.horn([[e[0] + x(0.012 + k * 0.014), e[1] + up * 0.17, e[2]], [e[0] + x(0.018 + k * 0.022), e[1] + up * 0.17 + Math.sign(up) * 0.06, e[2] + 0.018]], [0.0095, 0.007], 7, 4), a, { also });
  }
}

export const BODYWEAR: Partial<Record<GearKind, Make>> = {
  cape,
  collar: (f, a, b) => { for (const [o, col] of [[0.004, a], [-0.004, b]] as const) f.add('chest', f.sheet(7, 24, (u, v) => { const t = Math.PI + (u - 0.5) * 4.3, r = 0.092 + v * 0.075 + o; return [Math.sin(t) * r * 1.18, 1.525 + v * 0.17 * (0.55 + 0.45 * Math.sin(u * Math.PI)), Math.cos(t) * r - 0.005]; }), col); f.add('chest', f.ball(0.017, 14), '#e0304c', { at: [0, 1.488, 0.112], scale: [1, 1.2, 0.5], mat: 'glow' }); },
  shoulderPlates: shoulders,
  drums: (f, a, b) => {
    // The ring of drums of a thunder god floats behind the back.
    f.add('chest', f.ring(0.36, 0.01, 48), b, { at: [0, 1.56, -0.24], mat: 'metal' });
    for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2 + 0.39, at: V3 = [Math.sin(t) * 0.36, 1.56 + Math.cos(t) * 0.36, -0.24]; f.add('chest', f.tube(0.058, 0.058, 0.05, 22), a, { at, turn: [Math.PI / 2, 0, 0] }); f.add('chest', f.tube(0.051, 0.051, 0.056, 22), '#fbf1d4', { at, turn: [Math.PI / 2, 0, 0] }); f.add('chest', f.ring(0.056, 0.005, 20), b, { at: [at[0], at[1], -0.214], mat: 'metal' }); for (let k = 0; k < 3; k++) f.add('chest', f.plate(comma(k * Math.PI * 2 / 3), 0.003, 0), '#17130c', { at: [at[0], at[1], -0.2125] }); }
  },
  wings: (f, a, b, c) => {
    for (const s of [1, -1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 8 - row; i++) {
      const u = i / (7 - row), ang = 1.25 - u * 1.9 + row * 0.12, len = (0.49 - row * 0.13) * (1 - 0.32 * Math.abs(u - 0.35)), x0 = s * (0.09 + u * 0.13), y0 = 1.44 - u * 0.12, z = -0.14 - row * -0.012 - u * 0.02, dx = s * Math.cos(ang), dy = Math.sin(ang);
      f.add('chest', f.horn([[x0, y0, z], [x0 + dx * len * 0.4, y0 + dy * len * 0.4 + 0.02, z - 0.05], [x0 + dx * len * 0.8, y0 + dy * len * 0.8 + 0.01, z - 0.045], [x0 + dx * len, y0 + dy * len - 0.02, z - 0.02]], [0.012, 0.042 - row * 0.006, 0.03 - row * 0.004, 0.001], 7, 11), row === 2 ? b : row === 1 ? a : c, { scale: [1, 1, 1], to: [row === 0 ? a : b, (p) => ramp(0.45, 0.1, Math.hypot(p.x, p.y - 1.4)) * (row === 0 ? 0.6 : 1)], mat: 'glow', loose: (p) => ramp(0.2, 0.75, Math.hypot(p.x, p.y - 1.4)) * 2 });
    }
  },
  tail: (f, a, b, kind) => {
    const fur = { mat: 'fur', loose: (p: { z: number }) => ramp(-0.15, -0.5, p.z) * 1.7 } as const;
    if (kind === 'puff') f.add('hips', f.ball(0.062, 16), a, { at: [0, 1.0, -0.17], mat: 'fur' });
    else if (kind === 'ringed') f.add('hips', f.horn([[0, 0.98, -0.11], [0, 0.9, -0.28], [0.03, 0.87, -0.44], [0.08, 0.98, -0.6], [0.1, 1.12, -0.66]], [0.035, 0.06, 0.066, 0.055, 0.004], 12, 34), a, { ...fur, to: [b, (p) => (Math.sin((p.y * 0.9 - p.z) * 55) > 0.25 ? 1 : 0)] });
    else if (kind === 'curl') f.add('hips', f.horn([[0, 0.98, -0.12], [0, 1.06, -0.23], [0, 1.2, -0.25], [0.02, 1.24, -0.165], [0.03, 1.17, -0.14]], [0.03, 0.056, 0.062, 0.05, 0.004], 14, 18), a, { ...fur, to: [b, (p) => (p.z > -0.2 && p.y > 1.12 ? 1 : 0)] });
    else if (kind === 'fin') { f.add('hips', f.horn([[0, 0.99, -0.1], [0, 0.94, -0.28], [0, 0.92, -0.46]], [0.085, 0.045, 0.016], 14, 14), a, { loose: fur.loose }); f.add('hips', f.plate([[0, 0], [0.12, 0.19], [0.05, 0.03], [0.1, -0.13]], 0.014, 0.004), a, { at: [0, 0.92, -0.42], turn: [0, Math.PI / 2, 0], loose: 1.6 }); f.add('chest', f.plate([[0.05, 0.14], [0.14, -0.15], [-0.05, -0.13]].map(([x = 0, y = 0]) => [-x + 0.02, y]) as [number, number][], 0.02, 0.005), a, { at: [0, 1.36, -0.21], turn: [0, -Math.PI / 2, 0] }); } else if (kind === 'dragon') {
      const path: V3[] = [[0, 0.98, -0.1], [0, 0.86, -0.3], [0.05, 0.62, -0.5], [0.1, 0.55, -0.74], [0.04, 0.68, -0.95], [-0.04, 0.84, -1.0]]; f.add('hips', f.horn(path, [0.095, 0.08, 0.06, 0.042, 0.024, 0.004], 14, 32), a, { loose: (p) => ramp(-0.2, -0.95, p.z) * 2.2, to: [b, (p) => (Math.sin(p.z * 90) > 0.55 ? 0.8 : 0)] });
      for (let i = 0; i < 9; i++) { const u = i / 8, z = -0.16 - u * 0.66, y = 1.05 - 0.42 * ramp(0, 0.75, u) + 0.02; f.add('hips', f.cone(0.022, 0.085 - u * 0.03, 6), b, { at: [0.05 * ramp(0.1, 0.8, u), y - 0.01, z], turn: [-0.75, 0, 0], scale: [0.4, 1, 1], mat: 'metal', loose: ramp(-0.2, -0.95, z) * 2.2 }); }
    } else if (kind === 'flame') for (let i = 0; i < 6; i++) { const t = (i / 5 - 0.5) * 1.5; f.add('hips', f.horn([[0, 0.99, -0.12], [Math.sin(t) * 0.09, 1.08, -0.26], [Math.sin(t) * 0.17, 1.25 + 0.05 * Math.cos(t * 2), -0.29], [Math.sin(t) * 0.24, 1.4 + 0.1 * Math.cos(t), -0.24]], [0.02, 0.044, 0.034, 0.002], 9, 12), i % 2 ? a : b, fur); } else f.add('hips', f.horn([[0, 0.98, -0.11], [0, 0.9, -0.28], [0.02, 0.86, -0.44], [0.05, 0.98, -0.6], [0.05, 1.12, -0.64]], [0.03, 0.05, 0.055, 0.045, 0.004], 12, 20), a, { ...fur, to: [b, (p) => ramp(1, 1.08, p.y) * (p.z < -0.5 ? 1 : 0)] });
  },
  bandages: (f, a, b, kind) => {
    const full = kind === 'full';
    if (full) {
      // A cloth shell with a slit for the eyes, and strips lying on it at slightly different angles.
      f.add('head', f.sheet(20, 32, (u, v) => { const t = (u - 0.5) * Math.PI * 2, y = 1.85 - v * 0.27, k = Math.sqrt(Math.sin(Math.min(1, v * 2 + 0.01) * Math.PI * 0.5)) * (1 - 0.3 * ramp(0.72, 1, v)), slit = Math.abs(t) < 1 && y < 1.737 && y > 1.703 ? 0.72 : 1; return [Math.sin(t) * 0.09 * k * slit, y, 0.004 + Math.cos(t) * 0.108 * k * slit]; }), a, { to: ['#6d6244', (p) => (p.y < 1.737 && p.y > 1.703 && p.z > 0.045 ? 1 : 0.5 + 0.5 * Math.sin(p.y * 330 + p.x * 9) > 0.93 ? 0.55 : 0)] });
      for (let i = 0; i < 7; i++) { const y = [0.1, 0.075, 0.047, -0.026, -0.05, -0.074, -0.1][i]!, k = Math.sqrt(Math.max(0.1, 1 - ((y + 0.005) / 0.135) ** 2)); f.add('head', f.ring(1, 0.055, 34), a, { at: H(0, y, -0.004), turn: [Math.PI / 2 + Math.sin(i * 2.3) * 0.13, Math.sin(i * 1.7 + 1) * 0.16, 0], scale: [0.0885 * k, 0.1065 * k, 0.17] }); }
    } else for (let i = 0; i < 3; i++) f.add('head', f.ring(0.0925 + 0.002 * i, 0.0115, 28), a, { at: H(0, 0.075 - i * 0.02, 0), turn: [Math.PI / 2 + Math.sin(i * 2.3) * 0.16, Math.sin(i * 1.7) * 0.14, 0], scale: [0.86, 1.08, 1.15] });
    if (full) for (const s of [1, -1]) { f.add('head', f.ball(0.0125, 12), b, { at: H(s * 0.033, 0.002, 0.079), scale: [1.3, 0.75, 0.6], mat: 'glow' }); for (let i = 0; i < 5; i++) f.add(s > 0 ? 'foreArmL' : 'foreArmR', f.ring(0.05 - i * 0.0022, 0.0105, 18), a, { at: [s * (0.52 + i * 0.038), 1.42, 0], turn: [0, Math.PI / 2 + Math.sin(i * 3) * 0.2, 0] }); }
    f.add('head', f.sheet(8, 2, (u, v) => [0.03 + (u - 0.5) * 0.026, 1.77 - v * 0.24, -0.108 - v * 0.05]), a, { loose: (p) => ramp(1.75, 1.55, p.y) * 1.8 });
    if (!full) for (let i = 0; i < 4; i++) f.add('foreArmR', f.ring(0.049 - i * 0.002, 0.01, 16), a, { at: [-(0.53 + i * 0.034), 1.42, 0], turn: [0, Math.PI / 2 + 0.15, 0] });
  },
  manyArms,
  halo: (f, a, b, kind) => {
    if (kind === 'broken') { f.add('head', f.ring(0.095, 0.008, 30, 4.9), a, { at: H(0, 0.185, -0.02), turn: [Math.PI / 2 - 0.25, 0, 0.6], mat: 'glow' }); return; }
    if (kind === 'ring') { f.add('chest', f.ring(0.36, 0.007, 60), a, { at: [0, 1.62, -0.05], turn: [1.15, 0.35, 0], mat: 'glow' }); f.add('chest', f.ring(0.41, 0.004, 60), b, { at: [0, 1.62, -0.05], turn: [1.15, 0.35, 0], mat: 'glow' }); for (let i = 0; i < 5; i++) { const t = i * 1.9; f.add('chest', f.ball(0.016 + (i % 3) * 0.008, 12), i % 2 ? b : '#ffffff', { at: [Math.cos(t) * 0.36, 1.62 + Math.sin(t) * 0.12, -0.05 + Math.sin(t) * 0.33], mat: 'glow' }); } return; }
    f.add('chest', f.ring(0.25, 0.011, 54), a, { at: [0, 1.74, -0.17], mat: 'glow' }); f.add('chest', f.ring(0.215, 0.005, 54), b, { at: [0, 1.74, -0.17], mat: 'glow' });
    for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2, l = i % 2 ? 0.075 : 0.13; f.add('chest', f.horn([[Math.sin(t) * 0.265, 1.74 + Math.cos(t) * 0.265, -0.17], [Math.sin(t + 0.05) * (0.27 + l * 0.5), 1.74 + Math.cos(t + 0.05) * (0.27 + l * 0.5), -0.17], [Math.sin(t) * (0.27 + l), 1.74 + Math.cos(t) * (0.27 + l), -0.17]], [0.012, 0.014, 0.001], 6, 7), i % 2 ? b : a, { mat: 'glow' }); }
  },
};
