import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Kit, Look } from '../core/roster';

/** One 1024² texture per player, so a whole body is a single draw call. Regions in pixels: x, y, w, h. */
export const REGION = {
  shirt: [0, 0, 1024, 384], head: [0, 384, 512, 512], sleeve: [512, 384, 256, 128], socks: [768, 384, 256, 128],
  shorts: [512, 512, 512, 128], skin: [512, 640, 128, 128], boots: [640, 640, 128, 128], glove: [768, 640, 128, 128], eye: [896, 640, 128, 128],
} as const;
export type Region = keyof typeof REGION;
export const SIZE = 1024;

type Ctx = CanvasRenderingContext2D;
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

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
    const dark = mix(l.skin, '#1a0905', 0.35), warm = mix(l.skin, '#c0392b', 0.22);
    c.fillStyle = l.skin; c.fillRect(0, 0, w, h);
    const soft = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
      c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    };
    const cx = w / 2, Y = (f: number) => h * (1 - f); // f = 0 chin, 1 crown
    for (const s of [-1, 1]) { soft(cx + s * 52, Y(0.36), 40, 34, warm, 0.35); soft(cx + s * 40, Y(0.51), 34, 20, dark, 0.55); soft(cx + s * 20, Y(0.3), 12, 14, dark, 0.35); }
    soft(cx, Y(0.12), 40, 14, dark, 0.3); soft(cx, Y(0.27), 26, 8, dark, 0.5);
    // Lips.
    c.fillStyle = mix(l.skin, '#8e2f2a', 0.42); c.beginPath(); c.moveTo(cx - 29, Y(0.205)); c.quadraticCurveTo(cx - 10, Y(0.232), cx, Y(0.222)); c.quadraticCurveTo(cx + 10, Y(0.232), cx + 29, Y(0.205)); c.quadraticCurveTo(cx, Y(0.168), cx - 29, Y(0.205)); c.fill();
    c.strokeStyle = mix(l.skin, '#2a0c0a', 0.7); c.lineWidth = 2.4; c.beginPath(); c.moveTo(cx - 28, Y(0.205)); c.quadraticCurveTo(cx, Y(0.196), cx + 28, Y(0.205)); c.stroke();
    // Lids.
    for (const s of [-1, 1]) { c.strokeStyle = mix(l.skin, '#120604', 0.72); c.lineWidth = 3.4; c.beginPath(); c.moveTo(cx + s * 21, Y(0.482)); c.quadraticCurveTo(cx + s * 38, Y(0.525), cx + s * 58, Y(0.488)); c.stroke(); }
    // Eyebrows, stubble or beard and hair are painted strand by strand along soft masks.
    const strands = (n: number, col: string, alpha: number, len: number, at: (i: number) => [number, number, number] | null, lw = 1.5) => {
      c.strokeStyle = col; c.globalAlpha = alpha; c.lineWidth = lw; c.beginPath();
      for (let i = 0; i < n; i++) { const p = at(i); if (p) { c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(p[2]) * len, p[1] + Math.sin(p[2]) * len); } }
      c.stroke(); c.globalAlpha = 1;
    };
    const brow = mix(l.hair, '#000000', 0.25);
    strands(420, brow, 0.75, 8, (i) => { const u = hash(i), s = i % 2 ? 1 : -1; return [cx + s * (15 + u * 48), Y(0.553 + 0.022 * Math.sin(u * 2.6)) + (hash(i + 9) - 0.5) * 10 * (1 - u * 0.5), s > 0 ? -0.35 + u * 0.7 : Math.PI + 0.35 - u * 0.7]; });
    if (l.beard > 0) strands(Math.round(9000 * l.beard), mix(l.hair, l.skin, 0.15), 0.35 + l.beard * 0.45, 5, (i) => {
      const a = (hash(i) - 0.5) * 1.16, f = hash(i + 333) * 0.36, x = cx + a * w * 0.5, m = beardMask(a * Math.PI, f);
      return hash(i + 77) < m ? [x, Y(f), Math.PI / 2 + (hash(i + 5) - 0.5)] : null;
    });
    const hair = c.createLinearGradient(0, 0, 0, h * 0.6); hair.addColorStop(0, mix(l.hair, '#ffffff', 0.06)); hair.addColorStop(1, mix(l.hair, '#000000', 0.2));
    if (l.style !== 'shaved') {
      const id = c.getImageData(REGION.head[0], REGION.head[1], w, h), p = id.data, rgb = [1, 3, 5].map((i) => parseInt(l.hair.slice(i, i + 2), 16));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const m = Math.min(1, hairMask(l, (x / w - 0.5) * 2 * Math.PI, 1 - y / h) * 1.6);
        if (m <= 0) continue;
        const grain = 0.78 + 0.4 * hash(x * 0.7 + Math.floor(y / 7) * 31), i = (y * w + x) * 4, edge = hash(x * 3.1 + y * 17.7) < m ? Math.min(1, m + 0.35) : m * 0.6;
        for (let j = 0; j < 3; j++) p[i + j] = p[i + j]! + (rgb[j]! * grain - p[i + j]!) * edge;
      }
      c.putImageData(id, REGION.head[0], REGION.head[1]);
    } else strands(9000, l.hair, 0.22, 2, (i) => { const u = hash(i), f = hash(i + 400), m = hairMask({ ...l, style: 'crop' }, (u - 0.5) * 2 * Math.PI, f); return hash(i + 1) < m ? [u * w, Y(f), 1] : null; });
  });
}

const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1 hair coverage at azimuth a (0 = face, ±π = back) and height f (0 chin, 1 crown). Shared by paint and geometry. */
export function hairMask(l: Look, a: number, f: number): number {
  const s = Math.abs(a);
  // Hairline: forehead with temple recession, sideburn in front of the ear, nape behind.
  const line = s < 0.55 ? 0.775 - 0.03 * Math.cos(s * 5) : s < 0.95 ? 0.795 - (s - 0.55) * 0.3 : s < 1.3 ? 0.675 - (s - 0.95) * 0.75 : s < 1.75 ? 0.5 + (s - 1.3) * 0.25 : 0.6 - (s - 1.75) * 0.32;
  let m = sm(line - 0.012, line + 0.03, f);
  if (l.style === 'fade') m *= 0.25 + 0.75 * sm(0.6, 0.86, f);
  if (l.style === 'mohawk') m *= Math.max(0.12, 1 - sm(0.028, 0.045, Math.abs(Math.sin(a)) * Math.sqrt(Math.max(0, 1 - (2 * f - 1.05) ** 2)) * 0.075) * 0.88);
  return m;
}
export const beardMask = (a: number, f: number) => {
  const s = Math.abs(a), top = s < 0.32 ? 0.265 : 0.22 + (s - 0.32) * 0.16;
  const mouth = Math.hypot(a / 0.24, (f - 0.2) / 0.035) < 1 ? 0 : 1;
  return sm(top, top - 0.05, f) * mouth * (1 - sm(1.45, 1.75, s));
};

export function paintPlayer(kit: Kit, look: Look, number: number, name: string, sponsor: string): CanvasTexture {
  const el = document.createElement('canvas'); el.width = el.height = SIZE;
  const c = el.getContext('2d', { willReadFrequently: true })!;
  shirt(c, kit, number, name, sponsor); head(c, look);
  clip(c, 'socks', (w, h) => { c.fillStyle = kit.socks; c.fillRect(0, 0, w, h); c.fillStyle = kit.shorts; c.fillRect(0, 10, w, 9); c.fillRect(0, 26, w, 5); c.fillStyle = 'rgba(0,0,0,.05)'; for (let x = 0; x < w; x += 6) c.fillRect(x, 0, 2, h); });
  clip(c, 'shorts', (w, h) => { c.fillStyle = kit.shorts; c.fillRect(0, 0, w, h); c.fillStyle = kit.shirt; c.fillRect(w * 0.23, 0, w * 0.04, h); c.fillRect(w * 0.73, 0, w * 0.04, h); c.fillRect(0, h - 7, w, 5); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(hash(i + 3) * w, hash(i + 21) * h, 5, 60); } });
  clip(c, 'skin', (w, h) => { c.fillStyle = look.skin; c.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { c.fillStyle = i % 2 ? 'rgba(120,40,20,.03)' : 'rgba(255,220,190,.03)'; c.beginPath(); c.arc(hash(i) * w, hash(i + 500) * h, 5, 0, 7); c.fill(); } });
  clip(c, 'boots', (w, h) => { c.fillStyle = kit.boots; c.fillRect(0, 0, w, h); c.fillStyle = mix(kit.boots, '#000000', 0.75); c.fillRect(0, h * 0.8, w, h * 0.2); c.fillStyle = kit.socks; c.save(); c.translate(w * 0.5, h * 0.45); for (const x of [-34, 22]) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x + 14, 20); c.lineTo(x + 28, -22); c.lineTo(x + 14, -22); c.fill(); } c.restore(); });
  clip(c, 'glove', (w, h) => { c.fillStyle = kit.gloves ?? look.skin; c.fillRect(0, 0, w, h); if (kit.gloves) { c.fillStyle = '#10141c'; c.fillRect(0, 0, w * 0.16, h); c.fillStyle = kit.boots; c.fillRect(w * 0.16, 0, w * 0.05, h); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2; for (let y = 8; y < h; y += 14) { c.beginPath(); c.moveTo(w * 0.24, y); c.lineTo(w, y); c.stroke(); } } });
  clip(c, 'eye', (w, h) => { c.fillStyle = '#f1efea'; c.fillRect(0, 0, w, h); const d = (r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.fill(); }; d(25, '#20140d'); d(22, '#5a3a22'); d(12, '#060404'); c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2 + 8, h / 2 - 9, 4, 0, 7); c.fill(); });
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}
