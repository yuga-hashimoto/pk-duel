import { Color } from 'three';
import type { Gear, GearKind } from '../../core/cards/art';
import { HEAD, ramp, type Forge, type V3 } from './forge';

type Make = (f: Forge, a: string, b: string, c: string) => void;
const H = (x: number, y: number, z: number): V3 => [HEAD.x + x, HEAD.y + y, HEAD.z + z];
const star = (r: number, k = 5, inner = 0.45): [number, number][] => Array.from({ length: k * 2 }, (_, i) => { const a = (i / (k * 2)) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });

/** Things worn on the head and neck of people. */
export const HATS: Partial<Record<GearKind, Make>> = {
  tie: (f, a) => {
    f.add('chest', f.plate([[-0.016, 0], [0.016, 0], [0.011, -0.024], [-0.011, -0.024]], 0.012), a, { at: [0, 1.518, 0.1], turn: [-0.5, 0, 0] });
    f.add('chest', f.plate([[-0.012, 0], [0.012, 0], [0.027, -0.25], [0, -0.285], [-0.027, -0.25]], 0.006), a, { at: [0, 1.495, 0.122], turn: [-0.13, 0, 0], loose: (p) => ramp(1.4, 1.2, p.y) * 1.1 });
  },
  glasses: (f, a) => {
    for (const s of [1, -1]) { f.add('head', f.ring(0.0245, 0.0033, 22), a, { at: H(s * 0.034, -0.004, 0.094), scale: [1.08, 0.86, 1] }); f.add('head', f.horn([[s * 0.06, 1.717, 0.098], [s * 0.081, 1.72, 0.06], [s * 0.086, 1.718, -0.01]], [0.003, 0.003, 0.003], 6, 6), a); }
    f.add('head', f.horn([[-0.011, 1.718, 0.106], [0, 1.722, 0.11], [0.011, 1.718, 0.106]], [0.003, 0.003, 0.003], 6, 5), a);
  },
  headband: (f, a, b) => {
    f.add('head', f.tube(0.1, 0.098, 0.026, 28, true), a, { at: H(0, 0.05, -0.002), scale: [0.88, 1, 1.05], turn: [-0.1, 0, 0] }); f.add('head', f.tube(0.095, 0.093, 0.026, 28, true), a, { at: H(0, 0.05, -0.002), scale: [-0.88, 1, 1.05], turn: [-0.1, 0, 0] });
    f.add('head', f.ball(0.011, 12), b, { at: H(0, 0.062, 0.103), scale: [1, 1, 0.35] });
    for (const s of [1, -1]) f.add('head', f.sheet(6, 2, (u, v) => [s * (0.012 + v * 0.03) + (u - 0.5) * 0.022, 1.765 - v * 0.17, -0.105 - v * 0.03 - Math.sin(v * 5) * 0.008]), a, { loose: (p) => ramp(1.76, 1.6, p.y) * 1.6 });
  },
  strawHat: (f, a, b) => {
    f.add('head', f.turned([[0.001, 0.098], [0.05, 0.095], [0.082, 0.07], [0.094, 0.02], [0.1, 0], [0.14, -0.008], [0.19, -0.02], [0.215, -0.03], [0.212, -0.036], [0.14, -0.016], [0.09, -0.008]], 32), a, { at: H(0, 0.062, -0.005), turn: [-0.06, 0, 0] });
    f.add('head', f.tube(0.097, 0.1025, 0.024, 28, true), b, { at: H(0, 0.076, -0.005), turn: [-0.06, 0, 0] });
  },
  chefHat: (f, a) => {
    f.add('head', f.tube(0.09, 0.093, 0.055, 28), a, { at: H(0, 0.085, -0.004), scale: [0.95, 1, 1.05] });
    for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; f.add('head', f.ball(0.052, 14), a, { at: H(Math.cos(t) * 0.055, 0.145, Math.sin(t) * 0.058 - 0.004) }); }
    f.add('head', f.ball(0.075, 16), a, { at: H(0, 0.16, -0.004), scale: [1, 0.7, 1] });
  },
  cap: (f, a, b, c) => {
    if (c === 'knit') { // a soft cap with ribs and a rolled edge, no peak
      const dark = `#${new Color(a).multiplyScalar(0.62).getHexString()}`, rib = (p: { x: number; z: number }) => (Math.sin(Math.atan2(p.x, p.z) * 22) > 0.2 ? 0.7 : 0);
      f.add('head', f.dome(0.1, 0.5, 44), a, { at: H(0, 0.042, -0.008), scale: [0.95, 1.02, 1.1], turn: [-0.16, 0, 0], to: [dark, rib] });
      f.add('head', f.ring(0.0975, 0.014, 56), a, { at: H(0, 0.044, -0.008), turn: [Math.PI / 2 - 0.16, 0, 0], scale: [0.95, 1.1, 1], to: [dark, (p) => (Math.sin(Math.atan2(p.x, p.z) * 34) > 0 ? 0.7 : 0)] });
      return;
    }
    f.add('head', f.dome(0.1, 0.5), a, { at: H(0, 0.036, -0.008), scale: [0.94, 1, 1.08], turn: [-0.05, 0, 0] });
    f.add('head', f.sheet(5, 16, (u, v) => { const t = (u - 0.5) * 2.1; return H(Math.sin(t) * (0.09 + v * 0.008), 0.05 - v * 0.012 - Math.abs(t) * v * 0.012, Math.cos(t) * (0.103 + v * 0.085) - 0.006); }), b);
    f.add('head', f.ball(0.01, 8), b, { at: H(0, 0.131, -0.012), scale: [1, 0.6, 1] });
  },
  headphones: (f, a, b) => {
    f.add('head', f.ring(0.103, 0.009, 26, Math.PI), a, { at: H(0, 0.012, -0.006), scale: [0.94, 1.22, 1] });
    for (const s of [1, -1]) { f.add('head', f.tube(0.036, 0.036, 0.03, 20), a, { at: H(s * 0.098, 0, -0.006), turn: [0, 0, Math.PI / 2] }); f.add('head', f.tube(0.026, 0.026, 0.034, 20), b, { at: H(s * 0.1, 0, -0.006), turn: [0, 0, Math.PI / 2], mat: 'glow' }); }
  },
  fireHat: (f, a, b) => {
    f.add('head', f.dome(0.106, 0.5), a, { at: H(0, 0.028, -0.006), scale: [0.92, 1.04, 1.06], mat: 'metal' });
    f.add('head', f.tube(0.1, 0.13, 0.012, 30), a, { at: H(0, 0.03, -0.018), scale: [0.95, 1, 1.18], mat: 'metal' });
    for (let i = -2; i <= 2; i++) f.add('head', f.horn([H(i * 0.032, 0.035, 0.09 - Math.abs(i) * 0.012), H(i * 0.018, 0.12, 0.03), H(i * 0.012, 0.128, -0.04)], [0.004, 0.006, 0.004], 6, 8), a);
    f.add('head', f.plate([[-0.027, -0.03], [0.027, -0.03], [0.032, 0.02], [0, 0.045], [-0.032, 0.02]], 0.006), b, { at: H(0, 0.072, 0.1), turn: [-0.25, 0, 0], mat: 'metal' });
  },
  cowboyHat: (f, a, b) => {
    f.add('head', f.turned([[0.001, 0.112], [0.045, 0.122], [0.075, 0.105], [0.087, 0.05], [0.096, 0]], 28), a, { at: H(0, 0.062, -0.005), scale: [0.9, 1, 1.1], turn: [-0.05, 0, 0] });
    f.add('head', f.sheet(4, 34, (u, v) => { const t = u * Math.PI * 2, r = 0.085 + v * 0.115, c = Math.cos(t), s = Math.sin(t); return [c * r * 0.95, 1.782 + v * v * 0.065 * Math.abs(c) ** 1.5 - v * 0.018 * Math.abs(s), s * r * 1.12 + 0.003]; }), a);
    f.add('head', f.tube(0.0915, 0.098, 0.022, 28, true), b, { at: H(0, 0.078, -0.005), scale: [0.91, 1, 1.11], turn: [-0.05, 0, 0] });
  },
  santaHat: (f, a, b) => {
    f.add('head', f.horn([H(0, 0.05, -0.008), H(0, 0.12, -0.015), H(0.03, 0.175, -0.045), H(0.09, 0.16, -0.075), H(0.125, 0.09, -0.08)], [0.1, 0.083, 0.052, 0.027, 0.012], 20, 18), a);
    f.add('head', f.ring(0.094, 0.023, 28), b, { at: H(0, 0.054, -0.006), turn: [Math.PI / 2, 0, 0], scale: [0.95, 1.06, 1], mat: 'fur' }); f.add('head', f.ball(0.028, 12), b, { at: H(0.128, 0.075, -0.08), mat: 'fur' });
  },
  bigBeard: (f, a) => {
    f.add('head', f.horn([H(0, -0.03, 0.07), H(0, -0.09, 0.088), H(0, -0.16, 0.088), H(0, -0.225, 0.075)], [0.05, 0.072, 0.055, 0.01], 16, 14), a, { scale: [1, 1, 1], mat: 'fur', also: ['chest', (p) => ramp(1.62, 1.48, p.y) * 0.35] });
    for (const s of [1, -1]) { f.add('head', f.horn([H(s * 0.004, -0.036, 0.108), H(s * 0.032, -0.046, 0.104), H(s * 0.062, -0.034, 0.088), H(s * 0.074, -0.014, 0.076)], [0.011, 0.014, 0.009, 0.002], 8, 10), a, { mat: 'fur' }); f.add('head', f.horn([H(s * 0.05, -0.09, 0.05), H(s * 0.075, -0.045, 0.035), H(s * 0.083, 0.02, 0.015)], [0.04, 0.024, 0.008], 10, 8), a, { mat: 'fur' }); }
  },
  pirateHat: (f, a, b) => {
    f.add('head', f.dome(0.1, 0.5), a, { at: H(0, 0.045, -0.006), scale: [0.94, 0.8, 1.06] });
    f.add('head', f.sheet(5, 34, (u, v) => { const t = u * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = 0.092 + v * 0.05, up = 0.06 + 0.085 * Math.max(0, s) ** 0.7 + 0.05 * Math.max(0, -s); return [c * (r + v * 0.05 * Math.abs(c)), 1.766 + v * up, s * r * 0.98 + 0.002]; }), a, { to: [b, (p) => ramp(0.9, 1, (p.y - 1.766) / (0.06 + 0.085 * Math.max(0, p.z / 0.13) + 0.05 * Math.max(0, -p.z / 0.13) + 0.001))] });
    f.add('head', f.ball(0.02, 12), '#f3efe2', { at: H(0, 0.105, 0.128), scale: [1, 1, 0.4] }); for (const s of [1, -1]) { f.add('head', f.horn([H(-s * 0.03, 0.07, 0.123), H(s * 0.03, 0.095, 0.132)], [0.004, 0.004], 6, 3), '#f3efe2'); f.add('head', f.ball(0.005, 8), a, { at: H(s * 0.007, 0.106, 0.136) }); }
  },
  eyePatch: (f, a) => { f.add('head', f.plate([[-0.022, 0.018], [0.022, 0.018], [0.018, -0.012], [0, -0.024], [-0.018, -0.012]], 0.005), a, { at: H(0.034, -0.002, 0.097), turn: [0, 0.3, 0] }); f.add('head', f.ring(0.1, 0.0032, 30), a, { at: H(0, 0.018, -0.003), turn: [Math.PI / 2 - 0.12, 0.28, 0], scale: [0.86, 1.02, 1] }); },
  hornHelmet: (f, a, b) => {
    f.add('head', f.dome(0.105, 0.5), a, { at: H(0, 0.03, -0.006), scale: [0.92, 1.05, 1.05], mat: 'metal' }); f.add('head', f.ring(0.1, 0.009, 30), '#b98a3a', { at: H(0, 0.032, -0.006), turn: [Math.PI / 2, 0, 0], scale: [0.93, 1.06, 1], mat: 'metal' });
    f.add('head', f.box(0.012, 0.05, 0.008), '#b98a3a', { at: H(0, 0.012, 0.105), mat: 'metal' }); f.add('head', f.horn([H(0, 0.03, 0.1), H(0, 0.125, 0.05), H(0, 0.142, -0.02), H(0, 0.04, -0.115)], [0.007, 0.009, 0.009, 0.007], 6, 12), '#b98a3a', { mat: 'metal' });
    for (const s of [1, -1]) f.add('head', f.horn([H(s * 0.082, 0.065, 0), H(s * 0.15, 0.075, 0.01), H(s * 0.195, 0.135, 0.02), H(s * 0.188, 0.225, 0.02)], [0.031, 0.027, 0.018, 0.002], 14, 16), b, { to: ['#6b5a3f', (p) => ramp(0.12, 0.085, Math.abs(p.x))] });
  },
  wrestlerMask: (f, a, b, c) => {
    f.add('head', f.ball(0.1, 34), a, { at: H(0, 0.002, -0.002), scale: [0.87, 1.24, 1.02], to: [b, (p) => (Math.abs(p.x) < 0.02 + Math.max(0, p.y - 1.74) * 0.25 && p.y > 1.735 ? 1 : 0)] });
    for (const s of [1, -1]) { f.add('head', f.ball(0.026, 16), b, { at: H(s * 0.036, 0.002, 0.086), scale: [1.25, 0.8, 0.5], turn: [0, s * 0.35, s * 0.35] }); f.add('head', f.ball(0.017, 14), '#0c0a0a', { at: H(s * 0.036, 0.001, 0.093), scale: [1.25, 0.75, 0.5], turn: [0, s * 0.35, s * 0.35] }); f.add('head', f.ball(0.006, 8), '#ffffff', { at: H(s * 0.034, 0.002, 0.101), scale: [1, 1, 0.5] }); f.add('head', f.plate([[0, 0], [0.05, 0.03], [0.036, 0], [0.05, -0.03]], 0.004), b, { at: H(s * 0.066, 0.05, 0.05), turn: [0, s * 0.9, s > 0 ? 0.3 : Math.PI - 0.3] }); }
    f.add('head', f.ball(0.026, 16), c, { at: H(0, -0.062, 0.087), scale: [1.2, 0.6, 0.45] }); f.add('head', f.ball(0.018, 14), '#7a2320', { at: H(0, -0.062, 0.094), scale: [1.2, 0.42, 0.4] }); f.add('head', f.plate(star(0.022), 0.004), c, { at: H(0, 0.085, 0.078), turn: [-0.6, 0, 0] });
  },
  witchHat: (f, a, b) => {
    f.add('head', f.horn([H(0, 0.05, -0.01), H(0, 0.13, -0.02), H(0.008, 0.22, -0.045), H(0.03, 0.3, -0.09), H(0.055, 0.32, -0.15)], [0.1, 0.07, 0.042, 0.02, 0.002], 20, 20), a);
    f.add('head', f.turned([[0.08, 0.008], [0.15, 0.002], [0.215, -0.012], [0.22, -0.018], [0.15, -0.008], [0.08, -0.004]], 36), a, { at: H(0, 0.056, -0.01), turn: [-0.08, 0, 0.05] });
    f.add('head', f.tube(0.093, 0.102, 0.025, 28, true), b, { at: H(0, 0.075, -0.012) }); f.add('head', f.box(0.034, 0.032, 0.008), '#f0c14b', { at: H(0, 0.076, 0.088), turn: [-0.2, 0, 0], mat: 'metal' });
  },
  ninjaHood: (f, a, b) => {
    f.add('head', f.sheet(18, 34, (u, v) => { const t = (u - 0.5) * Math.PI * 2, y = 1.856 - v * 0.3, k = Math.sqrt(Math.sin(Math.min(1, v * 2 + 0.01) * Math.PI * 0.5)), open = Math.abs(t) < 1 && y < 1.744 && y > 1.7; const r = open ? 0.6 : 1; return [Math.sin(t) * 0.093 * k * r * (y < 1.62 ? 0.86 : 1), y, 0.004 + Math.cos(t) * 0.112 * k * r]; }), a);
    f.add('head', f.sheet(3, 14, (u, v) => { const t = (u - 0.5) * 1.7; return [Math.sin(t) * 0.099, 1.752 + v * 0.036, 0.006 + Math.cos(t) * 0.119]; }), b, { mat: 'metal' });
    f.add('head', f.ring(0.009, 0.0022, 14), a, { at: H(0, 0.052, 0.119) });
    for (const s of [1, -1]) f.add('head', f.sheet(6, 2, (u, v) => [s * (0.01 + v * 0.05) + (u - 0.5) * 0.03, 1.765 - v * 0.2, -0.11 - v * 0.06]), a, { loose: (p) => ramp(1.76, 1.58, p.y) * 1.8 });
  },
  scarf: (f, a, b, c) => {
    if (c === 'bib') { // tied round the neck, hanging round on the chest
      f.add('chest', f.ring(0.084, 0.017, 30), a, { at: [0, 1.55, -0.004], turn: [Math.PI / 2 + 0.16, 0, 0], scale: [1.05, 1.02, 1] });
      f.add('chest', f.sheet(14, 22, (u, v) => { const s = (u - 0.5) * 2, y = 1.548 - v * (0.07 + 0.115 * Math.sqrt(1 - s * s * 0.94)); return [s * (0.082 + 0.05 * ramp(0, 0.55, v)), y, 0.074 + 0.084 * ramp(1.545, 1.4, y) - s * s * 0.024]; }), a, { to: [`#${new Color(a).multiplyScalar(0.8).getHexString()}`, (p) => (Math.sin(p.y * 420) > 0.5 ? 1 : 0)] });
      return;
    }
    f.add('chest', f.ring(0.082, 0.026, 26), a, { at: [0, 1.548, 0.002], turn: [Math.PI / 2 + 0.12, 0, 0], scale: [1.08, 1.12, 1.15] }); f.add('chest', f.ring(0.092, 0.02, 26), a, { at: [0, 1.522, 0.004], turn: [Math.PI / 2 - 0.1, 0.1, 0], scale: [1.08, 1.12, 1.1] });
    const long = c === 'long' ? 0.72 : 0.24;
    for (const s of c === 'long' ? [1, -1] : [1]) f.add('chest', c === 'long' ? f.sheet(14, 3, (u, v) => [s * (0.03 + v * 0.05) + (u - 0.5) * 0.075, 1.54 - v * long, -0.11 - v * 0.1 - Math.sin(v * 7) * 0.02]) : f.sheet(8, 3, (u, v) => [0.045 + (u - 0.5) * 0.06, 1.53 - v * long, 0.115 + Math.sin(v * 3) * 0.02]), a, { loose: (p) => ramp(1.5, 1.5 - long, p.y) * (c === 'long' ? 2.4 : 1.2), to: [b, () => 0] });
  },
  beetleHorn: (f, a, b) => {
    f.add('head', f.dome(0.108, 0.52), a, { at: H(0, 0.036, -0.008), scale: [0.94, 1.02, 1.08], turn: [-0.12, 0, 0], mat: 'metal' });
    f.add('head', f.ring(0.107, 0.008, 34), b, { at: H(0, 0.034, -0.008), turn: [Math.PI / 2 - 0.12, 0, 0], scale: [0.94, 1.08, 1], mat: 'metal' });
    f.add('head', f.horn([H(0, 0.146, 0.01), H(0, 0.13, -0.07), H(0, 0.07, -0.115)], [0.004, 0.004, 0.003], 6, 10), b, { mat: 'metal' }); // where the wing cases meet
    // The forked horn: one stem, two branches, each split again.
    f.add('head', f.horn([H(0, 0.085, 0.08), H(0, 0.15, 0.135), H(0, 0.201, 0.15), H(0, 0.235, 0.14)], [0.034, 0.025, 0.019, 0.017], 12, 14), b, { mat: 'metal' });
    for (const s of [1, -1]) {
      f.add('head', f.horn([H(0, 0.228, 0.142), H(s * 0.04, 0.252, 0.14), H(s * 0.068, 0.272, 0.13)], [0.017, 0.012, 0.01], 9, 9), b, { mat: 'metal' });
      f.add('head', f.horn([H(s * 0.062, 0.268, 0.132), H(s * 0.102, 0.274, 0.135), H(s * 0.118, 0.293, 0.128)], [0.01, 0.007, 0.001], 7, 7), b, { mat: 'metal' });
      f.add('head', f.horn([H(s * 0.062, 0.268, 0.132), H(s * 0.062, 0.293, 0.122), H(s * 0.048, 0.31, 0.11)], [0.01, 0.007, 0.001], 7, 7), b, { mat: 'metal' });
      f.add('head', f.horn([H(s * 0.05, 0.08, 0.085), H(s * 0.095, 0.12, 0.11), H(s * 0.125, 0.11, 0.12)], [0.005, 0.004, 0.008], 6, 8), a, { mat: 'metal' });
    }
    f.add('head', f.horn([H(0, 0.135, 0.02), H(0, 0.177, 0.03), H(0, 0.191, 0.065)], [0.022, 0.012, 0.002], 9, 9), b, { mat: 'metal' });
  },
  topknot: (f, a) => { f.add('head', f.horn([H(0, 0.1, -0.05), H(0, 0.14, -0.05), H(0, 0.146, -0.01), H(0, 0.13, 0.045)], [0.026, 0.022, 0.026, 0.02], 12, 12), a, { scale: [1, 1, 1] }); f.add('head', f.ring(0.024, 0.005, 14), '#e9e4d8', { at: H(0, 0.12, -0.05), turn: [Math.PI / 2, 0, 0] }); for (const s of [1, -1]) f.add('head', f.ball(0.04, 14), a, { at: H(s * 0.058, 0.03, -0.045), scale: [0.8, 1.2, 1.1] }); },
  crown: (f, a, b) => {
    f.add('head', f.tube(0.1, 0.095, 0.034, 28, true), a, { at: H(0, 0.075, -0.004), scale: [0.92, 1, 1.05], mat: 'metal' });
    for (let i = 0; i < 7; i++) { const t = ((i - 3) / 7) * 3.6, h = 0.075 - Math.abs(i - 3) * 0.012; f.add('head', f.plate([[-0.017, 0], [0.017, 0], [0.02, h * 0.55], [0, h], [-0.02, h * 0.55]], 0.005), a, { at: H(Math.sin(t) * 0.09, 0.09, Math.cos(t) * 0.103 - 0.004), turn: [0, t, 0], mat: 'metal' }); f.add('head', f.ball(0.007, 8), b, { at: H(Math.sin(t) * 0.094, 0.09 + h * 0.5, Math.cos(t) * 0.108 - 0.004), mat: 'glow' }); }
  },
  kabuto: (f, a, b, c) => {
    f.add('head', f.dome(0.112, 0.52), a, { at: H(0, 0.035, -0.008), scale: [0.94, 1.02, 1.06], mat: 'metal' });
    for (let i = 0; i < 9; i++) { const t = (i / 9) * Math.PI * 2; f.add('head', f.horn([H(Math.sin(t) * 0.105, 0.035, Math.cos(t) * 0.118 - 0.008), H(Math.sin(t) * 0.075, 0.115, Math.cos(t) * 0.085 - 0.008), H(0, 0.15, -0.008)], [0.004, 0.004, 0.003], 5, 7), b, { mat: 'metal' }); }
    f.add('head', f.sheet(3, 18, (u, v) => { const t = (u - 0.5) * 2; return [Math.sin(t) * (0.108 + v * 0.03), 1.762 - v * 0.012, 0.004 + Math.cos(t) * (0.12 + v * 0.045)]; }), a, { mat: 'metal' });
    // Neck guard in lames.
    for (let i = 0; i < 4; i++) f.add('head', f.sheet(2, 26, (u, v) => { const t = Math.PI + (u - 0.5) * 3.7, r = 0.115 + (i + v) * 0.016; return [Math.sin(t) * r, 1.752 - (i + v) * 0.03, Math.cos(t) * r * 1.03]; }), i % 2 ? c : a, { mat: i % 2 ? 'matte' : 'metal' });
    // Crest: a wide pair of golden horns.
    for (const s of [1, -1]) f.add('head', f.plate([[0, 0], [0.03 * s, 0.008], [0.075 * s, 0.06], [0.1 * s, 0.15], [0.082 * s, 0.205], [0.078 * s, 0.14], [0.05 * s, 0.075], [0.012 * s, 0.045]], 0.005), b, { at: H(0, 0.075, 0.118), turn: [-0.18, 0, 0], mat: 'metal' });
    f.add('head', f.tube(0.021, 0.021, 0.007, 20), b, { at: H(0, 0.09, 0.121), turn: [Math.PI / 2 - 0.2, 0, 0], mat: 'metal' });
    f.add('head', f.horn([H(-0.075, -0.055, 0.045), H(-0.045, -0.085, 0.085), H(0, -0.098, 0.1), H(0.045, -0.085, 0.085), H(0.075, -0.055, 0.045)], [0.006, 0.014, 0.018, 0.014, 0.006], 10, 14), c, { mat: 'matte' });
  },
  nemes: (f, a, b) => {
    const band = (p: { x: number; y: number }) => (Math.sin(p.y * 190 + Math.abs(p.x) * 60) > 0.15 ? 1 : 0);
    f.add('head', f.dome(0.112, 0.5), a, { at: H(0, 0.03, -0.012), scale: [0.95, 0.98, 1.08], to: [b, band], mat: 'metal' });
    for (const s of [1, -1]) f.add('head', f.sheet(16, 8, (u, v) => { const w = 0.05 + 0.055 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.5); return [s * (0.07 + u * w * (1 - v * 0.35)), 1.765 - v * 0.235, 0.05 - u * 0.085 + v * 0.045 + Math.sin(u * Math.PI) * 0.016]; }), a, { to: [b, band], also: ['chest', (p) => ramp(1.62, 1.48, p.y) * 0.8], mat: 'metal' });
    f.add('head', f.ring(0.103, 0.0085, 26, Math.PI), a, { at: H(0, 0.045, -0.01), turn: [Math.PI / 2, 0, 0], scale: [0.93, 1.07, 1], mat: 'metal' });
    f.add('head', f.horn([H(0, 0.05, 0.103), H(0, 0.085, 0.125), H(0, 0.125, 0.115), H(0, 0.135, 0.14)], [0.009, 0.013, 0.016, 0.004], 10, 12), a, { mat: 'metal' }); f.add('head', f.horn([H(0, -0.1, 0.09), H(0, -0.15, 0.1), H(0, -0.19, 0.115)], [0.014, 0.013, 0.017], 10, 8), b, { mat: 'metal' });
  },
  knightHelm: (f, a, b, c) => {
    f.add('head', f.turned([[0.001, 0.15], [0.04, 0.142], [0.08, 0.108], [0.1, 0.05], [0.102, -0.02], [0.094, -0.09], [0.088, -0.13], [0.105, -0.16]], 34), a, { at: H(0, 0, 0), scale: [0.94, 1, 1.12], mat: 'metal' });
    f.add('head', f.horn([H(0, 0.05, 0.1), H(0, -0.01, 0.145), H(0, -0.1, 0.105)], [0.05, 0.055, 0.04], 20, 12), a, { scale: [1, 1, 1], mat: 'metal' });
    f.add('head', f.box(0.15, 0.011, 0.03), '#07090d', { at: H(0, 0.012, 0.13) }); f.add('head', f.box(0.012, 0.19, 0.02), b, { at: H(0, -0.01, 0.145), turn: [0, 0, 0], mat: 'metal' });
    for (const s of [1, -1]) { f.add('head', f.box(0.105, 0.007, 0.01), b, { at: H(s * 0.045, 0.026, 0.139), turn: [0, s * 0.45, 0], mat: 'metal' }); for (let i = 0; i < 4; i++) f.add('head', f.ball(0.0055, 8), '#07090d', { at: H(s * (0.026 + (i % 2) * 0.02), -0.045 - (i >> 1) * 0.024, 0.153 - (i % 2) * 0.012) }); f.add('head', f.tube(0.016, 0.016, 0.012, 16), b, { at: H(s * 0.1, 0.02, 0.02), turn: [0, 0, Math.PI / 2], mat: 'metal' }); }
    f.add('head', f.horn([H(0, 0.13, 0.04), H(0, 0.235, 0), H(0, 0.24, -0.09), H(0, 0.13, -0.18), H(0, -0.02, -0.2)], [0.012, 0.036, 0.044, 0.036, 0.004], 12, 20), c, { mat: 'fur', loose: (p) => ramp(0, -0.2, p.z) * 1.6 });
  },
  oniHorns: (f, a) => { for (const s of [1, -1]) f.add('head', f.horn([H(s * 0.042, 0.075, 0.055), H(s * 0.056, 0.125, 0.07), H(s * 0.05, 0.185, 0.055)], [0.018, 0.013, 0.001], 12, 12), a, { to: ['#c9963b', (p) => ramp(0.1, 0.0, p.y - 1.79)] }); for (const s of [1, -1]) f.add('head', f.cone(0.0055, 0.024, 8), '#fffbe8', { at: H(s * 0.021, -0.052, 0.103), scale: [1, 1, 1] }); },
  flameCrest: (f, a, b) => {
    for (let i = 0; i < 9; i++) { const u = i / 8, x = Math.sin(i * 2.4) * 0.022, h = 0.13 + 0.12 * Math.sin(Math.PI * (0.25 + u * 0.6)), y = 0.1 - u * u * 0.09, z = 0.05 - u * 0.16; f.add('head', f.horn([H(x, y - 0.03, z), H(x * 1.4, y + h * 0.4, z - 0.015), H(x * 2.4, y + h * 0.75, z - 0.055), H(x * 2.8, y + h, z - 0.12)], [0.028, 0.03, 0.016, 0.0008], 10, 12), a, { to: [b, (p) => ramp(1.92, 1.8, p.y)], mat: 'glow', loose: (p) => ramp(1.84, 2.02, p.y) * 1.8 }); }
    for (const s of [1, -1]) f.add('head', f.horn([H(s * 0.07, 0.02, 0.05), H(s * 0.095, 0.05, 0.03), H(s * 0.13, 0.12, -0.03)], [0.009, 0.013, 0.001], 8, 10), a, { to: [b, (p) => ramp(1.8, 1.74, p.y)], mat: 'glow' });
  },
};
export type { Make }; export { H, star };
export const isHat = (g: Gear): boolean => g[0] in HATS;
