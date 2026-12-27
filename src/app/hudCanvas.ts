import { GOAL_H, GOAL_HALF_W, SPOT_Z } from '../core/constants';
import { targetBounds, type TargetZone } from '../core/targetDrill';
import type { InputHub } from '../input/hub';
import type { KickSim } from '../core/session';
import type { Role, Vec2 } from '../core/types';
import type { GameView } from '../render/gameView';

const LIME = '#c8ff2e', CORAL = '#ff5a4e', INK = 'rgba(4,8,16,.55)';
/** seconds of the finger that shows how to shoot, and how long one round takes */
const SHOW = 0.7, ROUND = 2.4;

const CALM = matchMedia('(prefers-reduced-motion: reduce)');

/** The spot in the goal that the kick is meant for, and its kind in words. */
export interface Aim { at: Vec2; name: string; /** the finger is still drawing it */ drawn: boolean }
export interface HudState {
  /** share of the time to flick that remains, above 1 before it starts to matter */
  left: number;
  aim: Aim | null; time: number;
  /** show how to shoot */
  coach: boolean;
  targetZone?: TargetZone;
}

/** Everything on the HUD that moves every frame, drawn on one 2D canvas (no React, no layout). */
export class HudCanvas {
  private readonly c: CanvasRenderingContext2D; private w = 1; private h = 1; private readonly p: Vec2 = { x: 0, y: 0 };
  constructor(private readonly el: HTMLCanvasElement) { this.c = el.getContext('2d')!; }
  resize(w: number, h: number): void { const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.el.width = w * d; this.el.height = h * d; this.c.setTransform(d, 0, 0, d, 0, 0); }
  clear(): void { this.c.clearRect(0, 0, this.w, this.h); }

  draw(sim: KickSim, role: Role | null, hub: InputHub, view: GameView, o: HudState): void {
    this.clear();
    if (role === 'shooter' && sim.phase !== 'result') {
      if (o.targetZone !== undefined && (sim.phase === 'ready' || sim.phase === 'runup')) this.drillArea(view,o.targetZone);
      if (sim.phase === 'ready' && o.coach && !hub.touching) this.demo(view, o.time, o.targetZone);
      if (o.aim) this.target(view, o.aim, hub);
      this.flick(sim, hub, view, o.left);
    }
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
    if (sim.t > 0.1) return;
    c.globalAlpha = hub.drawing ? 1 : 0.35; if (hub.drawing || sim.locked) this.path(hub); c.globalAlpha = 1;
  }

  /** Mark the same world-space area that the goal-line crossing will be judged against. */
  private drillArea(view: GameView, zone: TargetZone): void {
    const {c,p}=this, {left,right,bottom,top}=targetBounds(zone);
    c.save();c.beginPath();
    const corners=[[left,bottom],[left,top],[right,top],[right,bottom]] as const;
    corners.forEach(([x,y],i)=>{view.project(x,y,0,p);if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);});
    c.closePath();c.fillStyle='rgba(255,211,99,.07)';c.fill();
    c.strokeStyle=INK;c.lineWidth=5;c.stroke();
    c.strokeStyle='#ffdb6a';c.lineWidth=2.5;c.setLineDash([7,4]);c.stroke();c.restore();
  }

  /** A ring on the goal, as large as half a metre there. Red when it would miss the frame. */
  private target(view: GameView, aim: Aim, hub: InputHub): void {
    const { c, p, w } = this; view.project(aim.at.x + 0.27, aim.at.y, 0, p); const edge = p.x; view.project(aim.at.x, aim.at.y, 0, p);
    const r = Math.min(30, Math.max(9, Math.abs(edge - p.x))), x = Math.min(w - r - 6, Math.max(r + 6, p.x)), y = p.y, out = Math.abs(aim.at.x) > GOAL_HALF_W || aim.at.y > GOAL_H, col = out ? CORAL : LIME;
    this.arc(x, y, r, 0, 7, 6, INK); this.arc(x, y, r, 0, 7, 2.5, col); c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fillStyle = col; c.fill();
    const tip = hub.swipe[hub.swipe.length - 1]; if (!aim.drawn || !tip) return;
    // Beside the finger, where the thumb does not cover it.
    c.font = '700 15px system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif'; c.textAlign = 'center'; const half = c.measureText(aim.name).width / 2 + 10, tx = Math.min(w - half - 6, Math.max(half + 6, tip.x)), ty = Math.max(24, tip.y - 58);
    c.fillStyle = 'rgba(7,11,20,.8)'; c.fillRect(tx - half, ty - 15, half * 2, 27); c.fillStyle = LIME; c.fillText(aim.name, tx, ty + 4);
  }

  /** A finger that draws from the ball towards a corner or the selected drill area. */
  private demo(view: GameView, time: number, zone?: TargetZone): void {
    const { c, p } = this, at = CALM.matches ? 1.1 : time, u = (at % ROUND) / ROUND, side = Math.floor(at / ROUND) % 2 ? -1 : 1, k = Math.min(1, u * ROUND / SHOW), ease = 1 - (1 - k) ** 2, fade = u < 0.62 ? 1 : Math.max(0, 1 - (u - 0.62) / 0.2);
    if (fade <= 0) return;
    const b=zone===undefined?null:targetBounds(zone), x=b?(b.left+b.right)/2:side*2.7, y=b?(b.bottom+b.top)/2:0.9;
    view.project(0, 0.11, SPOT_Z, p); const x0 = p.x, y0 = Math.min(p.y, this.h * 0.86); view.project(x, y, 0, p); const x1 = x0 + (p.x - x0) * ease, y1 = y0 + (p.y - y0) * ease;
    c.save(); c.globalAlpha = fade * 0.9; c.lineCap = 'round'; const g = c.createLinearGradient(x0, y0, x1 + 0.01, y1); g.addColorStop(0, 'rgba(200,255,46,0)'); g.addColorStop(1, LIME); c.strokeStyle = g; c.lineWidth = 6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.beginPath(); c.arc(x1, y1, 15, 0, 7); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill(); this.arc(x1, y1, 15, 0, 7, 2.5, '#fff');
    if (k >= 1) { const e = Math.min(1, (u * ROUND - SHOW) / 0.35); view.project(x, y, 0, p); c.globalAlpha = fade * e; this.arc(p.x, p.y, 10 + (1 - e) * 14, 0, 7, 2.5, LIME); }
    c.restore();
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
