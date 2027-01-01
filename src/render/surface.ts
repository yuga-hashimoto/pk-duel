import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat } from 'three';
import type { Look } from '../core/roster';
import { REGION, SIZE, type Region } from './atlas';
import { azimuthOf, beardMask, beardStyleOf, hairMask } from './face';
import { hash } from './noise';

/** Size of the relief map; half of the colour atlas is enough for folds and pores. */
const N = 1024;
type Ctx = CanvasRenderingContext2D;

function region(c: Ctx, r: Region, draw: (w: number, h: number) => void): void {
  const [x, y, w, h] = REGION[r], k = N / SIZE;
  c.save(); c.scale(k, k); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); draw(w, h); c.restore();
}
/** One soft fold: a ridge with a valley beside it. */
function fold(c: Ctx, x: number, y: number, len: number, width: number, angle: number, strength: number, bow = 0): void {
  const steps = 14;
  c.save(); c.translate(x, y); c.rotate(angle);
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1), px = Math.sin(u * Math.PI) * bow, fade = Math.sin(u * Math.PI) ** 0.8, w = width * (0.55 + 0.45 * fade), g = c.createLinearGradient(px - w, 0, px + w, 0), a = strength * fade;
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(0.52, `rgba(255,255,255,${a})`); g.addColorStop(0.78, `rgba(0,0,0,${a * 0.35})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(px - w, (u - 0.5) * len, w * 2, len / steps + 1);
  }
  c.restore();
}

function reliefCanvas(look: Look, keeper: boolean, seed: number): HTMLCanvasElement {
  const el = document.createElement('canvas'); el.width = el.height = N;
  const c = el.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#808080'; c.fillRect(0, 0, N, N);
  const R = (i: number) => hash(i + seed * 17.3);
  region(c, 'shirt', (w, h) => {
    // Tension runs from the armpits towards the waist, the hem hangs in vertical waves, the small of the back bunches up.
    for (const side of [0.25, 0.75]) for (const dir of [-1, 1]) for (let i = 0; i < 6; i++) fold(c, w * side + dir * (34 + i * 17 + R(i) * 14), h * (0.36 + i * 0.075 + R(i + 9) * 0.05), 96 + R(i + 3) * 70, 11 + R(i + 5) * 8, dir * (0.95 - i * 0.12 + R(i + 7) * 0.2), 0.34, dir * 10);
    for (let i = 0; i < 26; i++) fold(c, ((i + R(i + 20)) / 26) * w, h * (0.84 + R(i + 30) * 0.12), 90 + R(i + 40) * 80, 10 + R(i + 50) * 9, (R(i + 60) - 0.5) * 0.35, 0.3, (R(i + 61) - 0.5) * 14);
    for (let i = 0; i < 16; i++) fold(c, R(i + 70) * w, h * (0.5 + R(i + 80) * 0.24), 60 + R(i + 90) * 70, 9 + R(i + 95) * 7, Math.PI / 2 + (R(i + 99) - 0.5) * 0.9, 0.25, 8);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, w, 15); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 15, w, 3); c.fillRect(0, h - 13, w, 2);
  });
  region(c, 'sleeve', (w, h) => {
    for (let i = 0; i < (keeper ? 30 : 13); i++) fold(c, R(i + 110) * w, h * (keeper ? R(i + 120) : 0.15 + R(i + 120) * 0.7), 44 + R(i + 130) * 40, 6 + R(i + 135) * 5, Math.PI / 2 + (R(i + 140) - 0.5) * 0.8, 0.34, 6);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, h - 16, w, 2);
  });
  region(c, 'shorts', (w, h) => {
    for (let i = 0; i < 26; i++) fold(c, ((i + R(i + 150)) / 26) * w, h * (0.35 + R(i + 160) * 0.5), 50 + R(i + 170) * 50, 8 + R(i + 175) * 7, (R(i + 180) - 0.5) * 0.7, 0.36, (R(i + 181) - 0.5) * 12);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, h - 10, w, 2);
  });
  region(c, 'socks', (w, h) => { for (let x = 0; x < w; x += 4) { c.fillStyle = x % 8 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.16)'; c.fillRect(x, 0, 2, h); } for (let i = 0; i < 9; i++) fold(c, R(i + 190) * w, h * (0.78 + R(i + 195) * 0.2), 40, 5, Math.PI / 2, 0.3); });
  region(c, 'skin', (w, h) => {
    for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.03)'; c.fillRect(R(i) * w, R(i + 0.5) * h, 1.3, 1.3); }
    for (let i = 0; i < 7; i++) fold(c, ((i + 0.5) / 7) * w, h * 0.45, h * 0.8, 9, (R(i + 200) - 0.5) * 0.2, 0.13, 4); // muscle lines
  });
  region(c, 'head', (w, h) => {
    for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.07)'; c.fillRect(R(i) * w, R(i + 0.5) * h, 1.4, 1.4); }
    const strand = (n: number, len: number, alpha: number, at: (i: number) => [number, number, number] | null) => { for (let i = 0; i < n; i++) { const p = at(i); if (!p) continue; c.strokeStyle = i % 2 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(p[2]) * len, p[1] + Math.sin(p[2]) * len); c.stroke(); } };
    const curly = look.style === 'curly' || look.style === 'afro' || look.style === 'locs';
    strand(look.style === 'shaved' ? 2500 : 15000, look.style === 'shaved' ? 2 : curly ? 5 : 13, 0.4, (i) => { const u = R(i), f = R(i + 0.31); return R(i + 0.7) < hairMask(look, azimuthOf(u), f) ? [u * w, h * (1 - f), curly ? R(i + 0.9) * 6.28 : Math.PI / 2 + (R(i + 0.9) - 0.5) * 0.7] : null; });
    if (look.beard > 0) strand(Math.round(5000 * look.beard), 5, 0.38, (i) => { const u = 0.5 + (R(i) - 0.5) * 0.86, f = R(i + 0.31) * 0.36; return R(i + 0.7) < beardMask(azimuthOf(u), f, beardStyleOf(look)) ? [u * w, h * (1 - f), Math.PI / 2 + (R(i + 0.9) - 0.5)] : null; });
  });
  region(c, 'boots', (w, h) => { c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, h * 0.78, w, 3); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.35)'; c.fillRect(w * (0.34 + i * 0.05), 0, 3, h * 0.35); } });
  region(c, 'glove', (w, h) => { c.fillStyle = 'rgba(0,0,0,.4)'; for (let y = 6; y < h; y += 12) c.fillRect(w * 0.24, y, w, 2); for (let x = 0.3; x < 1; x += 0.13) c.fillRect(w * x, 0, 2, h); });
  return el;
}

const ROUGH: Readonly<Record<Region, number>> = { shirt: 0.78, sleeve: 0.78, shorts: 0.8, socks: 0.92, skin: 0.5, head: 0.52, boots: 0.28, glove: 0.68, eye: 0.06 };

export interface Surface { normal: DataTexture; rough: DataTexture; dispose(): void }
/** Turns the painted relief into a normal map, and the regions into a gloss map. Skin is moist, cloth is dull, boots shine. */
export function paintSurface(look: Look, keeper: boolean, seed: number, wet = false): Surface {
  const src = reliefCanvas(look, keeper, seed).getContext('2d')!.getImageData(0, 0, N, N).data;
  const nrm = new Uint8Array(N * N * 4), at = (x: number, y: number) => src[(((y + N) % N) * N + ((x + N) % N)) * 4]!;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.0125, dy = (at(x, y + 1) - at(x, y - 1)) * 0.0125, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = ((N - 1 - y) * N + x) * 4;
    nrm[i] = 127.5 - dx * l * 127.5; nrm[i + 1] = 127.5 + dy * l * 127.5; nrm[i + 2] = 127.5 + l * 127.5; nrm[i + 3] = 255;
  }
  const M = 256, rgh = new Uint8Array(M * M * 4).fill(255), k = M / SIZE;
  for (const [name, [rx, ry, rw, rh]] of Object.entries(REGION) as [Region, readonly [number, number, number, number]][]) {
    for (let y = Math.floor(ry * k); y < (ry + rh) * k; y++) for (let x = Math.floor(rx * k); x < (rx + rw) * k; x++) {
      let v = ROUGH[name];
      if (name === 'head') { const u = (x / k - rx) / rw, f = 1 - (y / k - ry) / rh, a = azimuthOf(u); v = hairMask(look, a, f) > 0.5 && look.style !== 'shaved' ? 0.6 : Math.abs(a) < 0.5 && f > 0.28 ? 0.43 : 0.52; }
      const i = ((M - 1 - y) * M + x) * 4; rgh[i + 1] = Math.round((wet ? v * 0.62 : v) * 255); rgh[i + 2] = 0;
    }
  }
  const tex = (d: Uint8Array, n: number) => { const t = new DataTexture(d, n, n, RGBAFormat); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = NoColorSpace; t.needsUpdate = true; return t; };
  const normal = tex(nrm, N), rough = tex(rgh, M);
  return { normal, rough, dispose: () => { normal.dispose(); rough.dispose(); } };
}
