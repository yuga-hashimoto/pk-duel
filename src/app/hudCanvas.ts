import { IDEAL_RELEASE } from '../core/constants';
import type { InputHub } from '../input/hub';
import type { KickSim } from '../core/session';
import type { Vec2 } from '../core/types';
import type { GameView } from '../render/gameView';

const LIME = '#c8ff2e', CORAL = '#ff5a4e', INK = 'rgba(4,8,16,.55)';

/** Everything on the HUD that moves every frame, drawn on one 2D canvas (no React, no layout). */
export class HudCanvas {
  private readonly c: CanvasRenderingContext2D; private w = 1; private h = 1; private readonly p: Vec2 = { x: 0, y: 0 }; private readonly q: Vec2 = { x: 0, y: 0 };
  constructor(private readonly el: HTMLCanvasElement) { this.c = el.getContext('2d')!; }
  resize(w: number, h: number): void { const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.el.width = w * d; this.el.height = h * d; this.c.setTransform(d, 0, 0, d, 0, 0); }
  clear(): void { this.c.clearRect(0, 0, this.w, this.h); }

  draw(sim: KickSim, hub: InputHub, view: GameView, ring: boolean): void {
    this.clear();
    if (sim.o.human === 'shooter' && (sim.phase === 'ready' || sim.phase === 'runup')) this.aim(sim, hub, view, ring);
    if (sim.o.human === 'keeper' && sim.phase !== 'result') this.dive(sim, hub);
  }

  private arc(x: number, y: number, r: number, a: number, b: number, w: number, col: string): void { const { c } = this; c.beginPath(); c.arc(x, y, r, a, b); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }

  private aim(sim: KickSim, hub: InputHub, view: GameView, ring: boolean): void {
    const { c, p, q } = this, { t } = sim;
    // Until the charge starts the keeper's body matters more than the reticle.
    if (sim.phase === 'ready' && hub.device === 'touch') return;
    c.globalAlpha = sim.charge > 0 ? 1 : 0.45;
    view.project(sim.aim.x, sim.aim.y, 0, p); view.project(sim.aim.x + 1, sim.aim.y, 0, q);
    const metre = Math.abs(q.x - p.x), err = Math.max(9, sim.expectedError * metre * 1.6), R = Math.max(25, err + 11);
    this.arc(p.x, p.y, err, 0, 7, 4, INK); this.arc(p.x, p.y, err, 0, 7, 2, sim.locked ? LIME : '#fff');
    c.fillStyle = sim.locked ? LIME : '#fff'; c.beginPath(); c.arc(p.x, p.y, 2.6, 0, 7); c.fill();
    c.globalAlpha = 1;
    if (sim.phase !== 'runup' || (sim.charge === 0 && t < -0.95)) return;
    // Power: three quarters of a circle; the lime part is the clean range.
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5, at = (v: number) => a0 + (Math.min(1.2, v) / 1.2) * span;
    this.arc(p.x, p.y, R, a0, a0 + span, 7, INK); this.arc(p.x, p.y, R, at(0.6), at(0.9), 3, 'rgba(200,255,46,.45)');
    if (sim.charge > 0) this.arc(p.x, p.y, R, a0, at(sim.charge), 5, sim.charge > 0.95 ? CORAL : sim.charge >= 0.55 ? LIME : '#fff');
    if (ring && !sim.locked && t > -0.95 && t < 0.02) { const d = IDEAL_RELEASE - t, r = R + 6 + Math.abs(d) * 130, hot = Math.abs(d) <= sim.o.cfg.window; this.arc(p.x, p.y, R + 6, 0, 7, 1.5, 'rgba(255,255,255,.5)'); this.arc(p.x, p.y, r, 0, 7, hot ? 5 : 2.5, hot ? LIME : 'rgba(255,255,255,.85)'); }
  }

  private dive(sim: KickSim, hub: InputHub): void {
    const { c, w, h } = this, d = sim.keeper.dive;
    if (!d && hub.device === 'mouse' && hub.cursor) {
      // The screen edges stand for the goal: posts and bar as thin brackets, the glove follows the cursor.
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; const x = w * 0.045, y = h * 0.09, l = Math.min(w, h) * 0.08;
      for (const s of [0, 1]) { const X = s ? w - x : x, k = s ? -1 : 1; c.beginPath(); c.moveTo(X, y + l); c.lineTo(X, y); c.lineTo(X + k * l, y); c.stroke(); }
      this.arc(hub.cursor.x, hub.cursor.y, 17, 0, 7, 5, INK); this.arc(hub.cursor.x, hub.cursor.y, 17, 0, 7, 2.5, LIME);
    }
    if (hub.swipe.length > 1 && sim.t < 0.4) { c.beginPath(); hub.swipe.forEach((s, i) => (i ? c.lineTo(s.x, s.y) : c.moveTo(s.x, s.y))); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = 'rgba(200,255,46,.35)'; c.stroke(); c.lineWidth = 3; c.strokeStyle = LIME; c.stroke(); }
    if (d && sim.t - d.start < 0.45) {
      const k = 1 - (sim.t - d.start) / 0.45, a = d.dir === 0 ? (d.target.y > 1.6 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(-(d.target.y - 0.9) * 0.6, -d.dir), L = 40 + (1 - k) * 26, x = w / 2 + Math.cos(a) * L, y = h * 0.8 + Math.sin(a) * L;
      c.save(); c.globalAlpha = k; c.translate(x, y); c.rotate(a); c.fillStyle = LIME; c.beginPath(); c.moveTo(26, 0); c.lineTo(0, -15); c.lineTo(0, -5); c.lineTo(-30, -5); c.lineTo(-30, 5); c.lineTo(0, 5); c.lineTo(0, 15); c.fill(); c.restore();
    }
  }
}
