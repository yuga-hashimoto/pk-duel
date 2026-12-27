import { BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALL_R, GOAL_H, GOAL_HALF_W, NET_DEPTH, POST_R } from '../core/constants';
import type { Vec3 } from '../core/types';

interface Panel { nx: number; ny: number; rest: Float32Array; d: Float32Array; v: Float32Array; geo: BufferGeometry }

/** Elastic net: every knot is a damped spring coupled to its neighbours; the ball pushes knots it touches. */
export class GoalNet {
  readonly group = new Group();
  readonly netMaterial: MeshBasicMaterial;
  private readonly panels: Panel[] = [];
  private awake = 0;

  constructor(cell: number) {
    const el = document.createElement('canvas'); el.width = el.height = 64;
    const c = el.getContext('2d')!; c.strokeStyle = '#fff'; c.lineWidth = 4.2; c.strokeRect(0, 0, 64, 64);
    const map = new CanvasTexture(el); map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 8;
    this.netMaterial = new MeshBasicMaterial({ map, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
    const W = GOAL_HALF_W, H = GOAL_H, D = NET_DEPTH, T = 1.1;
    // Back slopes from the short top panel down to the ground bar.
    const top = (s: number) => -T + (T - D) * (1 - s);
    this.panel(2 * W, Math.hypot(H, D - T), cell, (u, v) => [-W + 2 * W * u, H * v, top(v)]);
    this.panel(2 * W, T, cell, (u, v) => [-W + 2 * W * u, H - 0.05 * Math.sin(Math.PI * v), -T * v]);
    for (const s of [-1, 1]) this.panel(D, H, cell, (u, v) => [s * W, H * v, top(v) * u]);
    this.frame();
  }

  private panel(w: number, h: number, cell: number, at: (u: number, v: number) => [number, number, number]): void {
    const nx = Math.max(3, Math.round(w / cell)), ny = Math.max(3, Math.round(h / cell)), n = (nx + 1) * (ny + 1);
    const rest = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i; rest.set(at(i / nx, j / ny), k * 3); uv.set([(i / nx) * (w / 0.13), (j / ny) * (h / 0.13)], k * 2);
      if (i < nx && j < ny) idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(rest.slice(), 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2)); geo.setIndex(idx);
    const m = new Mesh(geo, this.netMaterial); m.frustumCulled = false; m.renderOrder = 2; this.group.add(m);
    this.panels.push({ nx, ny, rest, d: new Float32Array(n * 3), v: new Float32Array(n * 3), geo });
  }

  private frame(): void {
    const H = GOAL_H + POST_R, X = GOAL_HALF_W + POST_R, parts: BufferGeometry[] = [];
    const bar = (len: number, r: number) => new CylinderGeometry(r, r, len, 16);
    for (const s of [-1, 1]) { const p = bar(H, POST_R); p.translate(s * X, H / 2, 0); parts.push(p); const b = new SphereGeometry(POST_R, 12, 8); b.translate(s * X, H, 0); parts.push(b); const g = bar(NET_DEPTH, 0.025); g.rotateX(Math.PI / 2); g.translate(s * X, 0.03, -NET_DEPTH / 2); parts.push(g); }
    const c = bar(2 * X, POST_R); c.rotateZ(Math.PI / 2); c.translate(0, H, 0); parts.push(c);
    const g = bar(2 * X, 0.025); g.rotateZ(Math.PI / 2); g.translate(0, 0.03, -NET_DEPTH); parts.push(g);
    const m = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })); m.castShadow = true; this.group.add(m);
  }

  reset(): void { for (const p of this.panels) { p.d.fill(0); p.v.fill(0); this.write(p); } this.awake = 0; }

  /** Rebuild only the visual springs from a recorded trajectory on seek.
   * Avoid uploading vertex buffers for every historical sample. */
  restoreReplayPath(path:readonly {dt:number;position:Vec3}[]):void {
    this.reset();
    if(!path.length)return;
    for(const sample of path)this.update(sample.dt,sample.position,false);
    for(const p of this.panels)this.write(p);
  }

  update(dt: number, ball: Vec3 | null,writePositions=true): void {
    // A paused redraw (camera, resize or still capture) must not couple the
    // ball to the spring grid again: contact displacements are not scaled by dt.
    if(!Number.isFinite(dt)||dt<=0)return;
    const touching = ball !== null && ball.z < 0.1 && ball.z > -3 && Math.abs(ball.x) < 4.2 && ball.y < 3;
    if (touching) this.awake = 2.5; else if ((this.awake -= dt) <= 0) return;
    const steps = Math.min(4, Math.max(1, Math.round(dt * 120))), h = Math.min(dt, 0.034) / steps;
    for (const p of this.panels) { for (let i = 0; i < steps; i++) this.integrate(p, h, touching ? ball : null); if(writePositions)this.write(p); }
  }

  private integrate(p: Panel, h: number, ball: Vec3 | null): void {
    const { nx, ny, d, v, rest } = p, row = nx + 1, R = BALL_R + 0.13;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (i === 0 || j === 0 || i === nx || j === ny) continue; // laced to the frame
      const k = (j * row + i) * 3;
      for (let a = 0; a < 3; a++) {
        const q = k + a, lap = d[q - 3]! + d[q + 3]! + d[q - row * 3]! + d[q + row * 3]! - 4 * d[q]!;
        v[q] = (v[q]! + (lap * 900 - d[q]! * 26 + (a === 1 ? -0.6 : 0)) * h) * (1 - 2.6 * h);
      }
      if (ball) {
        const x = rest[k]! + d[k]! - ball.x, y = rest[k + 1]! + d[k + 1]! - ball.y, z = rest[k + 2]! + d[k + 2]! - ball.z, l = Math.hypot(x, y, z);
        if (l < R && l > 1e-4) { const f = ((R - l) / l) * 0.5; d[k]! += x * f; d[k + 1]! += y * f; d[k + 2]! += z * f; v[k]! += x * f * 18; v[k + 1]! += y * f * 18; v[k + 2]! += z * f * 18; }
      }
    }
    for (let i = 0; i < d.length; i++) d[i]! += v[i]! * h;
  }

  private write(p: Panel): void {
    const a = p.geo.getAttribute('position') as BufferAttribute, arr = a.array as Float32Array;
    for (let i = 0; i < arr.length; i++) arr[i] = p.rest[i]! + p.d[i]!;
    a.needsUpdate = true;
  }
}
