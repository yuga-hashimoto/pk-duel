import { SPOT_Z } from '../core/constants';
import type { InputHub } from '../input/hub';
import type { KickSim } from '../core/session';
import type { Role, Vec2 } from '../core/types';
import type { GameView } from '../render/gameView';

const LIME = '#c8ff2e', CORAL = '#ff5a4e', INK = 'rgba(4,8,16,.55)';

/** Everything on the HUD that moves every frame, drawn on one 2D canvas (no React, no layout). */
export class HudCanvas {
  private readonly c: CanvasRenderingContext2D; private w = 1; private h = 1; private readonly p: Vec2 = { x: 0, y: 0 };
  constructor(private readonly el: HTMLCanvasElement) { this.c = el.getContext('2d')!; }
  resize(w: number, h: number): void { const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.el.width = w * d; this.el.height = h * d; this.c.setTransform(d, 0, 0, d, 0, 0); }
  clear(): void { this.c.clearRect(0, 0, this.w, this.h); }

  /** `left`: share of the time to flick that remains, above 1 before it starts to matter */
  draw(sim: KickSim, role: Role | null, hub: InputHub, view: GameView, left: number): void {
    this.clear();
    if (role === 'shooter' && sim.phase !== 'result') this.flick(sim, hub, view, left);
    if (role === 'keeper' && sim.phase !== 'result') this.dive(sim, hub);
  }

  private arc(x: number, y: number, r: number, a: number, b: number, w: number, col: string): void { const { c } = this; c.beginPath(); c.arc(x, y, r, a, b); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }

  private path(hub: InputHub): void {
    const { c } = this; if (hub.swipe.length < 2) return;
    c.beginPath(); hub.swipe.forEach((s, i) => (i ? c.lineTo(s.x, s.y) : c.moveTo(s.x, s.y))); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = 'rgba(200,255,46,.35)'; c.stroke(); c.lineWidth = 3; c.strokeStyle = LIME; c.stroke();
  }

  /** Nothing covers the keeper: only the time left, as an arc around the ball, and the line your finger draws. */
  private flick(sim: KickSim, hub: InputHub, view: GameView, left: number): void {
    const { c, p } = this;
    if (sim.phase === 'runup' && !sim.locked && left < 1) {
      view.project(0, 0.11, SPOT_Z, p); const y = Math.min(p.y, this.h - 34), a = -Math.PI / 2, k = Math.max(0, left);
      this.arc(p.x, y, 24, 0, 7, 7, INK); this.arc(p.x, y, 24, a, a + Math.PI * 2 * k, 4, k < 0.25 ? CORAL : LIME);
    }
    if (sim.phase === 'ready' || sim.t > 0.45) return;
    c.globalAlpha = sim.t > 0.1 ? 1 - (sim.t - 0.1) / 0.35 : sim.armed || sim.locked ? 1 : 0.4; this.path(hub); c.globalAlpha = 1;
  }

  private dive(sim: KickSim, hub: InputHub): void {
    const { c, w, h } = this, d = sim.keeper.dive;
    if (!d && hub.device === 'mouse' && hub.cursor) {
      // The screen edges stand for the goal: posts and bar as thin brackets, the glove follows the cursor.
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; const x = w * 0.045, y = h * 0.09, l = Math.min(w, h) * 0.08;
      for (const s of [0, 1]) { const X = s ? w - x : x, k = s ? -1 : 1; c.beginPath(); c.moveTo(X, y + l); c.lineTo(X, y); c.lineTo(X + k * l, y); c.stroke(); }
      this.arc(hub.cursor.x, hub.cursor.y, 17, 0, 7, 5, INK); this.arc(hub.cursor.x, hub.cursor.y, 17, 0, 7, 2.5, LIME);
    }
    if (sim.t < 0.4) this.path(hub);
    if (d && sim.t - d.start < 0.45) {
      const k = 1 - (sim.t - d.start) / 0.45, a = d.dir === 0 ? (d.target.y > 1.6 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(-(d.target.y - 0.9) * 0.6, -d.dir), L = 40 + (1 - k) * 26, x = w / 2 + Math.cos(a) * L, y = h * 0.8 + Math.sin(a) * L;
      c.save(); c.globalAlpha = k; c.translate(x, y); c.rotate(a); c.fillStyle = LIME; c.beginPath(); c.moveTo(26, 0); c.lineTo(0, -15); c.lineTo(0, -5); c.lineTo(-30, -5); c.lineTo(-30, 5); c.lineTo(0, 5); c.lineTo(0, 15); c.fill(); c.restore();
    }
  }
}
