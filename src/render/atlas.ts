import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Kit, Look } from '../core/roster';
import { azimuthAt, azimuthOf, beardMask, columnOf, faceOf, hairMask, MOUTH } from './face';
import { hash } from './noise';

/** One 1024² texture per player, so a whole body is a single draw call. Regions in pixels: x, y, w, h. */
export const REGION = {
  shirt: [0, 0, 1024, 384], head: [0, 384, 512, 512], sleeve: [512, 384, 256, 128], socks: [768, 384, 256, 128],
  shorts: [512, 512, 512, 128], skin: [512, 640, 128, 128], boots: [640, 640, 128, 128], glove: [768, 640, 128, 128], eye: [896, 640, 128, 128],
} as const;
export type Region = keyof typeof REGION;
export const SIZE = 1024;

type Ctx = CanvasRenderingContext2D;

const mix = (a: string, b: string, t: number) => {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

function clip(c: Ctx, r: Region, draw: (w: number, h: number) => void): void {
  const [x, y, w, h] = REGION[r];
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); draw(w, h); c.restore();
}

function pattern(c: Ctx, k: Kit, w: number, h: number, wrap: number): void {
  c.fillStyle = k.shirt; c.fillRect(0, 0, w, h);
  c.fillStyle = k.accent;
  if (k.pattern === 'stripes') for (let i = 0; i < wrap; i += 2) c.fillRect(((i + 0.5) * w) / wrap, 0, w / wrap, h);
  if (k.pattern === 'hoops') for (let i = 0; i < 6; i += 2) c.fillRect(0, h * (0.2 + i * 0.13), w, h * 0.13);
  if (k.pattern === 'fadeDown') { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0.3, k.shirt); g.addColorStop(1, k.accent); c.fillStyle = g; c.fillRect(0, 0, w, h); }
}

function shirt(c: Ctx, k: Kit, number: number, name: string, sponsor: string): void {
  clip(c, 'shirt', (w, h) => {
    pattern(c, k, w, h, 20);
    // Front is the middle of the region (u = 0.5), the back wraps around the edges.
    if (k.pattern === 'half') { c.fillStyle = k.accent; c.fillRect(w / 2, 0, w / 2, h); }
    if (k.pattern === 'sash') { c.fillStyle = k.accent; for (const o of [0, -w, w / 2 + w / 20, -w / 2 + w / 20]) { c.beginPath(); c.moveTo(o + w * 0.36, 40); c.lineTo(o + w * 0.45, 40); c.lineTo(o + w * 0.66, h); c.lineTo(o + w * 0.55, h); c.fill(); } }
    // Soft folds: waist, sides and below the chest.
    for (let i = 0; i < 26; i++) {
      const x = hash(i) * w, y = h * (0.45 + hash(i + 50) * 0.5), len = 40 + hash(i + 90) * 90, a = (hash(i + 7) - 0.5) * 0.9;
      const g = c.createLinearGradient(-7, 0, 7, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,.13)'); g.addColorStop(0.6, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = g; c.fillRect(-7, -len / 2, 14, len); c.restore();
    }
    for (const x of [w * 0.25, w * 0.75]) { c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x - 1, h * 0.3, 2, h); }
    c.fillStyle = k.shorts; c.fillRect(0, h - 9, w, 5); c.fillRect(0, 0, w, 16);
    const light = parseInt(k.shirt.slice(1, 3), 16) * 0.3 + parseInt(k.shirt.slice(3, 5), 16) * 0.59 + parseInt(k.shirt.slice(5, 7), 16) * 0.11 > 150;
    const ink = light ? '#10141c' : '#ffffff', halo = light ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.55)';
    const text = (s: string, x: number, y: number, size: number, sx = 1) => {
      c.save(); c.translate(x, y); c.scale(sx, 1); c.font = `800 ${size}px "Avenir Next Condensed","Arial Narrow",Impact,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = size * 0.1; c.strokeStyle = halo; c.lineJoin = 'round'; c.strokeText(s, 0, 0); c.fillStyle = ink; c.fillText(s, 0, 0); c.restore();
    };
    text(sponsor, w / 2, h * 0.43, 40);
    text(String(number), w / 2 + 78, h * 0.27, 34);
    c.fillStyle = k.accent; c.beginPath(); c.moveTo(w / 2 - 96, h * 0.22); c.lineTo(w / 2 - 62, h * 0.22); c.lineTo(w / 2 - 66, h * 0.31); c.lineTo(w / 2 - 79, h * 0.345); c.lineTo(w / 2 - 92, h * 0.31); c.fill(); c.strokeStyle = ink; c.lineWidth = 3; c.stroke();
    for (const x of [0, w]) { text(String(number), x, h * 0.5, 176, 1.05); text(name, x, h * 0.2, 34); }
  });
  clip(c, 'sleeve', (w, h) => { pattern(c, k, w, h, 6); if (k.pattern === 'half') { c.fillStyle = k.accent; c.fillRect(0, 0, w, h); } c.fillStyle = k.shorts; c.fillRect(0, h - 14, w, 10); });
}

function head(c: Ctx, l: Look): void {
  clip(c, 'head', (w, h) => {
    const dark = mix(l.skin, '#1a0905', 0.4), warm = mix(l.skin, '#c0392b', 0.24), F = faceOf(l), light = brightness(l.skin);
    c.fillStyle = l.skin; c.fillRect(0, 0, w, h);
    const Y = (f: number) => h * (1 - f), X = (x: number, f: number) => columnOf(azimuthAt(x, f)) * w; // x in millimetres beside the nose
    const blob = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
      c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(0.5, col + Math.round(a * 110).toString(16).padStart(2, '0')); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    };
    /** soft patch on both sides of the face; sizes in millimetres and in head heights */
    const soft = (x: number, f: number, rx: number, rf: number, col: string, a: number) => { for (const s of x ? [-1, 1] : [1]) blob(X(s * x, f), Y(f), Math.abs(X(x + rx, f) - X(x - rx, f)) / 2, rf * h, col, a); };
    // Blood and pigment are never even: blotches, then the red of cheeks, nose and chin.
    for (let i = 0; i < 260; i++) blob(hash(i + 3) * w, hash(i + 41) * h, 8 + hash(i + 7) * 26, 8 + hash(i + 9) * 22, i % 3 ? warm : i % 2 ? dark : mix(l.skin, '#ffe9c8', 0.5), 0.05 + hash(i + 5) * 0.05);
    soft(42, 0.39, 26, 0.085, warm, 0.34); soft(0, 0.36, 15, 0.05, warm, 0.34); soft(0, 0.09, 20, 0.05, warm, 0.16); soft(0, 0.7, 48, 0.08, mix(l.skin, '#ffe6c4', 0.5), 0.14);
    soft(32, 0.5, 25, 0.06, dark, 0.24); soft(31, 0.452, 17, 0.018, mix(l.skin, '#5a2a3a', 0.5), 0.3); soft(17, 0.525, 9, 0.03, dark, 0.3); soft(33, 0.548, 19, 0.012, dark, 0.34); // sockets, tired skin below, crease of the lid
    soft(13, 0.325, 8, 0.02, dark, 0.26); soft(6.8 * F.noseWide, 0.317, 4.4, 0.0075, mix(l.skin, '#1c0806', 0.86), 0.85); soft(6.8 * F.noseWide, 0.317, 2.6, 0.0045, '#120403', 0.8); soft(0, 0.297, 9, 0.01, dark, 0.16);
    // Folds from the nose to the mouth, and the forehead that has frowned before.
    const line = (p: readonly (readonly [number, number])[], col: string, a: number, lw: number) => { c.strokeStyle = col; c.lineCap = 'round'; for (const s of [-1, 1]) for (const k of [2.4, 1]) { c.globalAlpha = a / k; c.lineWidth = lw * k; c.beginPath(); p.forEach(([x, f], i) => (i ? c.lineTo(X(s * x, f), Y(f)) : c.moveTo(X(s * x, f), Y(f)))); c.stroke(); } c.globalAlpha = 1; };
    line([[17, 0.345], [21, 0.32], [25, 0.285], [28, 0.25]], dark, 0.16, 2.2);
    const age = 0.35 + 0.65 * hash(l.build * 91 + l.beard * 37 + light * 13); for (const f of [0.665, 0.695, 0.722]) line([[0, f - 0.004], [14, f], [30, f + 0.002], [42, f - 0.008]], dark, 0.075 * age, 1.6);
    line([[43, 0.497], [48, 0.488]], dark, 0.16 * age, 1.2); line([[43, 0.503], [49, 0.507]], dark, 0.13 * age, 1.2);
    // Lips: the upper one in shadow with a bow, the lower one catching the light.
    const lip = mix(l.skin, light > 0.45 ? '#a8484a' : '#6b2f33', light > 0.45 ? 0.42 : 0.4), half = 23.5, M = MOUTH, shape = (p: readonly (readonly [number, number])[], col: string, a: number) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); p.forEach(([x, f], i) => (i ? c.lineTo(X(x, f), Y(f)) : c.moveTo(X(x, f), Y(f)))); c.closePath(); c.fill(); c.globalAlpha = 1; };
    const arc = (top: (u: number) => number): [number, number][] => Array.from({ length: 21 }, (_, i) => { const u = i / 10 - 1; return [u * half, M + top(u)]; });
    for (const [grow, a] of [[1.12, 0.35], [1, 0.75]] as const) {
      shape([...arc((u) => (0.031 * (1 - Math.abs(u) ** 1.7) - 0.0075 * Math.exp(-((u / 0.16) ** 2))) * F.lips ** 0.5 * grow), ...arc(() => 0).reverse()], mix(lip, '#2a0c0a', 0.18), a);
      shape([...arc((u) => -0.041 * (1 - Math.abs(u) ** 2.3) * F.lips ** 0.5 * grow), ...arc(() => 0).reverse()], lip, a);
    }
    soft(0, M - 0.016, 13, 0.009, '#ffd9cc', 0.2); line([[0, M - 0.0005], [9, M + 0.001], [18, M - 0.0005], [24, M - 0.002]], mix(l.skin, '#1c0505', 0.86), 0.8, 1.7); soft(24.5, M - 0.001, 4, 0.01, dark, 0.45);
    // Eyebrows, stubble or beard and hair are painted strand by strand along soft masks.
    const strands = (n: number, col: string, alpha: number, len: number, at: (i: number) => [number, number, number] | null, lw = 1.3) => {
      c.strokeStyle = col; c.globalAlpha = alpha; c.lineWidth = lw; c.beginPath();
      for (let i = 0; i < n; i++) { const p = at(i); if (p) { c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(p[2]) * len, p[1] + Math.sin(p[2]) * len); } }
      c.stroke(); c.globalAlpha = 1;
    };
    const brow = mix(l.hair, '#000000', brightness(l.hair) > 0.5 ? 0.45 : 0.2);
    soft(28, 0.588, 21, 0.014, brow, 0.4);
    strands(900, brow, 0.62, 7, (i) => { const u = hash(i) ** 0.9, s = i % 2 ? 1 : -1, x = 11 + u * 35, f = 0.578 + 0.022 * Math.sin(u * 2.3) - 0.012 * u, lie = -1.25 + u * 1.5; return [X(s * x, f), Y(f) + (hash(i + 9) - 0.5) * 11 * (1 - u * 0.62) * F.brow ** 0.5, s > 0 ? lie : Math.PI - lie]; });
    const jaw = (i: number, k: number): [number, number, number] | null => { const u = 0.5 + (hash(i) - 0.5) * 0.86, f = hash(i + 333) * 0.36; return hash(i + 77) < beardMask(azimuthOf(u), f) * k ? [u * w, Y(f), Math.PI / 2 + (hash(i + 5) - 0.5)] : null; };
    // A shaved face still shows where the beard would be.
    const id0 = c.getImageData(REGION.head[0], REGION.head[1] + h * 0.6, w, h * 0.4), p0 = id0.data, tone = rgb(mix(l.hair, l.skin, 0.35)), shadow = 0.1 + 0.55 * Math.min(1, l.beard * 1.3);
    for (let y = 0; y < id0.height; y++) for (let x = 0; x < w; x++) { const m = beardMask(azimuthOf((x + 0.5) / w), 1 - (y + h * 0.6) / h) * shadow; if (m <= 0.004) continue; const i = (y * w + x) * 4, g = m * (0.75 + 0.5 * hash(x * 1.7 + y * 23.1)); for (let j = 0; j < 3; j++) p0[i + j] = p0[i + j]! + (tone[j]! - p0[i + j]!) * Math.min(1, g); }
    c.putImageData(id0, REGION.head[0], REGION.head[1] + h * 0.6);
    strands(3500, mix(l.hair, l.skin, 0.2), 0.16, 1.6, (i) => jaw(i, 1), 1);
    if (l.beard > 0) { strands(Math.round(12000 * l.beard), mix(l.hair, l.skin, 0.1), 0.3 + l.beard * 0.4, 5, (i) => jaw(i, 1.2), 1.1); strands(Math.round(2500 * l.beard), mix(l.hair, '#ffffff', 0.25), 0.25, 5, (i) => jaw(i + 7000, 1), 1); }
    if (l.style !== 'shaved') {
      const id = c.getImageData(REGION.head[0], REGION.head[1], w, h), p = id.data, hair = rgb(l.hair);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const m = Math.min(1, hairMask(l, azimuthOf((x + 0.5) / w), 1 - y / h) * 1.6);
        if (m <= 0) continue;
        const grain = 0.6 + 0.42 * hash(x * 0.7 + Math.floor(y / 9) * 31) + 0.12 * hash(x * 5.3), i = (y * w + x) * 4, edge = hash(x * 3.1 + y * 17.7) < m ? Math.min(1, m + 0.35) : m * 0.55;
        for (let j = 0; j < 3; j++) p[i + j] = p[i + j]! + (hair[j]! * grain - p[i + j]!) * edge;
      }
      c.putImageData(id, REGION.head[0], REGION.head[1]);
    } else strands(9000, l.hair, 0.22, 2, (i) => { const u = hash(i), f = hash(i + 400), m = hairMask({ ...l, style: 'crop' }, azimuthOf(u), f); return hash(i + 1) < m ? [u * w, Y(f), 1] : null; });
  });
}

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const brightness = (c: string) => { const [r = 0, g = 0, b = 0] = rgb(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
/** Iris colours: dark hair mostly has dark eyes, fair hair light ones. */
function iris(l: Look): readonly [rim: string, main: string, inner: string] {
  const fair = brightness(l.hair) > 0.32 && brightness(l.skin) > 0.55, n = hash(brightness(l.skin) * 91 + l.build * 17 + l.beard * 5);
  if (fair) return n < 0.5 ? ['#1d3140', '#5e88a4', '#9cb7bd'] : n < 0.8 ? ['#24352a', '#6d8560', '#a8a368'] : ['#2f2416', '#8a6a3c', '#b89554'];
  return n < 0.72 ? ['#150b07', '#3d2413', '#5c3a1f'] : ['#1f1409', '#5f411f', '#86633a'];
}
function eyeball(c: Ctx, l: Look): void {
  clip(c, 'eye', (w, h) => {
    c.fillStyle = '#e9e4dd'; c.fillRect(0, 0, w, h);
    const pink = c.createRadialGradient(w / 2, h / 2, w * 0.24, w / 2, h / 2, w * 0.5); pink.addColorStop(0, 'rgba(190,110,100,0)'); pink.addColorStop(1, 'rgba(186,96,88,.55)'); c.fillStyle = pink; c.fillRect(0, 0, w, h);
    const [rim, main, inner] = iris(l), RX = 24.5, RY = 29.5, ring = (k: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.ellipse(w / 2, h / 2, RX * k, RY * k, 0, 0, 7); c.fill(); };
    ring(1.06, 'rgba(40,24,18,.35)'); ring(1, rim); ring(0.88, main); ring(0.55, inner);
    c.lineWidth = 1; for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.283, k0 = 0.4 + hash(i) * 0.1, k1 = 0.66 + hash(i + 50) * 0.26; c.strokeStyle = i % 2 ? 'rgba(255,240,210,.2)' : 'rgba(0,0,0,.28)'; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * RX * k0, h / 2 + Math.sin(a) * RY * k0); c.lineTo(w / 2 + Math.cos(a) * RX * k1, h / 2 + Math.sin(a) * RY * k1); c.stroke(); }
    ring(0.4, '#050303');
    const lid = c.createLinearGradient(0, h * 0.24, 0, h * 0.62); lid.addColorStop(0, 'rgba(20,8,6,.8)'); lid.addColorStop(1, 'rgba(20,8,6,0)'); c.fillStyle = lid; c.fillRect(0, 0, w, h * 0.62); // the upper lid throws a shadow
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(w / 2 + 7, h / 2 - 9, 3.2, 4, 0, 0, 7); c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 9, 9); // plain white: teeth and the hollow of the mouth take their colour from the vertices
  });
}

export function paintPlayer(kit: Kit, look: Look, number: number, name: string, sponsor: string): CanvasTexture {
  const el = document.createElement('canvas'); el.width = el.height = SIZE;
  const c = el.getContext('2d', { willReadFrequently: true })!;
  shirt(c, kit, number, name, sponsor); head(c, look);
  clip(c, 'socks', (w, h) => { c.fillStyle = kit.socks; c.fillRect(0, 0, w, h); c.fillStyle = kit.shorts; c.fillRect(0, 10, w, 9); c.fillRect(0, 26, w, 5); c.fillStyle = 'rgba(0,0,0,.05)'; for (let x = 0; x < w; x += 6) c.fillRect(x, 0, 2, h); });
  clip(c, 'shorts', (w, h) => { c.fillStyle = kit.shorts; c.fillRect(0, 0, w, h); c.fillStyle = kit.shirt; c.fillRect(w * 0.23, 0, w * 0.04, h); c.fillRect(w * 0.73, 0, w * 0.04, h); c.fillRect(0, h - 7, w, 5); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(hash(i + 3) * w, hash(i + 21) * h, 5, 60); } });
  clip(c, 'skin', (w, h) => { c.fillStyle = look.skin; c.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { c.fillStyle = i % 2 ? 'rgba(120,40,20,.03)' : 'rgba(255,220,190,.03)'; c.beginPath(); c.arc(hash(i) * w, hash(i + 500) * h, 5, 0, 7); c.fill(); } });
  clip(c, 'boots', (w, h) => { c.fillStyle = kit.boots; c.fillRect(0, 0, w, h); c.fillStyle = mix(kit.boots, '#000000', 0.75); c.fillRect(0, h * 0.8, w, h * 0.2); c.fillStyle = kit.socks; c.save(); c.translate(w * 0.5, h * 0.45); for (const x of [-34, 22]) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x + 14, 20); c.lineTo(x + 28, -22); c.lineTo(x + 14, -22); c.fill(); } c.restore(); });
  clip(c, 'glove', (w, h) => { c.fillStyle = kit.gloves ?? look.skin; c.fillRect(0, 0, w, h); if (kit.gloves) { c.fillStyle = '#10141c'; c.fillRect(0, 0, w * 0.16, h); c.fillStyle = kit.boots; c.fillRect(w * 0.16, 0, w * 0.05, h); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2; for (let y = 8; y < h; y += 14) { c.beginPath(); c.moveTo(w * 0.24, y); c.lineTo(w, y); c.stroke(); } } });
  eyeball(c, look);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}
