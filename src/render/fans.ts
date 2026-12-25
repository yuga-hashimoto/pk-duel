import { hash } from './noise';

/** Painted spectators: 16 people in two moods, calm (two upper rows) and cheering (two lower rows). Clothes are grey and get their colour per person. */
export const FANS = { cols: 8, rows: 4, cell: 128, tall: 256 } as const;

const SKIN = ['#e3b08a', '#c98e64', '#8a5a3c', '#f0c6a2', '#5e3a26', '#d9a27a', '#a86f4a', '#efc09a'] as const;
const HAIR = ['#1b1410', '#3a2415', '#0d0a09', '#8a5a2b', '#120e0c', '#5a5450', '#1d1512', '#b98a4a'] as const;

export function paintFans(c: CanvasRenderingContext2D): void {
  for (let i = 0; i < FANS.cols * FANS.rows; i++) {
    const up = i >= 16, k = i % 16, r = (n: number) => hash(k * 7.3 + n * 3.1), skin = SKIN[(k * 5 + 1) % 8]!, hair = HAIR[(k * 3) % 8]!;
    c.save(); c.translate((i % FANS.cols) * FANS.cell + FANS.cell / 2, Math.floor(i / FANS.cols) * FANS.tall + FANS.tall);
    const s = k === 7 ? 0.8 : 0.93 + r(1) * 0.09; c.scale(s, s); // one of them is a child
    const wide = 31 + r(2) * 7, top = -118, grey = (v: number) => `rgb(${v},${v},${v})`, tone = 190 + r(3) * 50;
    // Body: shoulders catch the light, the lap disappears behind the row in front.
    const body = c.createLinearGradient(0, top, 0, 0); body.addColorStop(0, grey(tone)); body.addColorStop(0.35, grey(tone * 0.86)); body.addColorStop(1, grey(tone * 0.34));
    c.fillStyle = body; c.beginPath(); c.moveTo(-wide - 3, 0); c.quadraticCurveTo(-wide - 9, -78, -wide + 3, top + 16); c.quadraticCurveTo(-13, top - 5, 0, top - 4); c.quadraticCurveTo(13, top - 5, wide - 3, top + 16); c.quadraticCurveTo(wide + 9, -78, wide + 3, 0); c.fill();
    const side = c.createLinearGradient(-wide, 0, wide, 0); side.addColorStop(0, 'rgba(0,0,0,.42)'); side.addColorStop(0.3, 'rgba(0,0,0,0)'); side.addColorStop(0.72, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = side; c.fill();
    if (k % 4 === 0) { c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(-1.5, top + 4, 3, 114); } // zip
    if (k % 4 === 1) { c.strokeStyle = 'rgba(0,0,0,.24)'; c.lineWidth = 5; c.beginPath(); c.arc(0, top + 1, 15, 0.1, Math.PI - 0.1); c.stroke(); } // hood
    if (k % 4 === 2) { c.fillStyle = 'rgba(255,255,255,.30)'; c.fillRect(-wide + 2, -82, wide * 2 - 4, 11); } // chest stripe
    c.lineCap = c.lineJoin = 'round';
    /** an arm through shoulder, elbow and hand */
    const arm = (q: number, ex: number, ey: number, hx: number, hy: number, bare: boolean) => {
      const from = [q * (wide - 5), top + 20] as const;
      c.strokeStyle = grey(tone * 0.82); c.lineWidth = 17; c.beginPath(); c.moveTo(...from); c.lineTo(ex, ey); if (!bare) c.lineTo(ex + (hx - ex) * 0.8, ey + (hy - ey) * 0.8); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 4; c.beginPath(); c.moveTo(from[0] - q * 7, from[1] + 6); c.lineTo(ex - q * 7, ey + 2); c.stroke();
      if (bare) { c.strokeStyle = skin; c.lineWidth = 11; c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx, hy); c.stroke(); }
      c.fillStyle = skin; c.beginPath(); c.arc(hx, hy, 8, 0, 7); c.fill();
    };
    const bare = r(5) < 0.4, mood = k % 4;
    if (!up) {
      if (mood === 0) { arm(-1, -wide - 5, -58, -10, -40, bare); arm(1, wide + 5, -58, 12, -38, bare); } // hands in the lap
      if (mood === 1) { arm(-1, -wide - 4, -64, 16, -66, bare); arm(1, wide + 4, -62, -16, -58, bare); } // arms crossed
      if (mood === 2) { arm(-1, -wide - 4, -52, -20, -24, bare); arm(1, wide + 5, -58, 9, -98, false); } // chin in the hand
      if (mood === 3) { arm(-1, -wide - 5, -56, -18, -30, bare); arm(1, wide + 4, -72, 20, -122, bare); c.fillStyle = '#0d1016'; c.fillRect(12, -146, 14, 24); c.fillStyle = '#8fb6ff'; c.fillRect(14, -143, 10, 17); } // filming
    } else {
      if (mood === 0) { arm(-1, -wide - 12, -138, -wide + 2, -196, bare); arm(1, wide + 12, -138, wide - 2, -200, bare); }
      if (mood === 1) { arm(-1, -wide - 9, -112, -7, -182, bare); arm(1, wide + 9, -112, 7, -182, bare); } // clapping above the head
      if (mood === 2) { arm(-1, -wide - 14, -134, -wide - 10, -194, bare); arm(1, wide + 14, -134, wide + 10, -194, bare); c.fillStyle = k > 7 ? '#c5362e' : '#2459cf'; c.fillRect(-wide - 16, -206, wide * 2 + 32, 17); c.fillStyle = 'rgba(255,236,170,.85)'; for (const x of [-34, -12, 10, 32]) c.fillRect(x, -206, 7, 17); } // scarf held high
      if (mood === 3) { arm(-1, -wide - 7, -70, -26, -104, bare); arm(1, wide + 9, -140, wide + 1, -204, bare); } // one fist
    }
    // Head: neck in shadow, light from above.
    c.fillStyle = shade(skin, 0.62); c.fillRect(-9, top - 14, 18, 22);
    const face = c.createLinearGradient(0, top - 52, 0, top); face.addColorStop(0, shade(skin, 1.12)); face.addColorStop(0.6, skin); face.addColorStop(1, shade(skin, 0.66));
    const hy = top - 30; c.fillStyle = face; c.beginPath(); c.ellipse(0, hy, 17, 22, 0, 0, 7); c.fill(); for (const q of [-1, 1]) { c.beginPath(); c.ellipse(q * 17, hy + 2, 3.5, 6, 0, 0, 7); c.fill(); }
    c.fillStyle = hair;
    if (k % 5 === 1) { c.beginPath(); c.moveTo(-20, hy + 26); c.quadraticCurveTo(-25, hy - 26, 0, hy - 27); c.quadraticCurveTo(25, hy - 26, 20, hy + 26); c.lineTo(13, hy + 18); c.quadraticCurveTo(17, hy - 10, 0, hy - 13); c.quadraticCurveTo(-17, hy - 10, -13, hy + 18); c.fill(); } // long
    else if (k % 5 === 3) { c.fillStyle = grey(120 + r(8) * 110); c.beginPath(); c.ellipse(0, hy - 8, 19, 17, 0, Math.PI, 0); c.fill(); c.fillRect(-19, hy - 10, 38, 5); if (k > 8) c.fillRect(-15, hy - 9, 30, 6); else { c.beginPath(); c.arc(0, hy - 27, 5, 0, 7); c.fill(); } } // cap or knitted hat
    else if (k !== 12) { c.beginPath(); c.moveTo(-18, hy + 1); c.quadraticCurveTo(-21, hy - 26, 0, hy - 25); c.quadraticCurveTo(21, hy - 26, 18, hy + 1); c.quadraticCurveTo(14, hy - 9, 0, hy - 11); c.quadraticCurveTo(-14, hy - 9, -18, hy + 1); c.fill(); }
    c.fillStyle = 'rgba(30,14,8,.62)'; for (const q of [-1, 1]) { c.fillRect(q * 7 - 3.2, hy - 1, 6.4, 2.8); c.globalAlpha = 0.5; c.fillRect(q * 7 - 4, hy - 5.5, 8, 2); c.globalAlpha = 1; }
    c.fillStyle = 'rgba(70,24,14,.35)'; c.fillRect(-2.4, hy + 6, 4.8, 2.4);
    if (up) { c.fillStyle = 'rgba(48,8,8,.85)'; c.beginPath(); c.ellipse(0, hy + 13, 5.4, 6.2, 0, 0, 7); c.fill(); } else { c.fillStyle = 'rgba(90,30,22,.55)'; c.fillRect(-5, hy + 11.5, 10, 2); }
    if (k % 6 === 2) { c.fillStyle = shade(hair, 1); c.globalAlpha = 0.7; c.beginPath(); c.ellipse(0, hy + 14, 13, 9, 0, 0, Math.PI); c.fill(); c.globalAlpha = 1; } // beard
    if (k % 3 === 2 && !(up && mood === 2)) { const col = k > 7 ? '#b8322b' : '#2351bd'; c.fillStyle = col; c.beginPath(); c.moveTo(-17, top - 9); c.quadraticCurveTo(0, top + 9, 17, top - 9); c.lineTo(18, top + 4); c.quadraticCurveTo(0, top + 22, -18, top + 4); c.fill(); c.fillRect(6, top + 6, 11, 44); c.fillStyle = 'rgba(255,236,180,.8)'; for (const y of [12, 28]) c.fillRect(6, top + y, 11, 6); } // scarf
    c.restore();
  }
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
