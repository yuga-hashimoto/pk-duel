import { AdditiveBlending, BufferAttribute, Color, CircleGeometry, DoubleSide, BufferGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Camera } from 'three';
import { BALL_R } from '../core/constants';
import type { BallState } from '../core/types';

/** Classic pentagon layout coloured per vertex: no texture, no seams. */
export function ballMesh(high: boolean): Mesh {
  const g = new IcosahedronGeometry(BALL_R, high ? 24 : 9), p = g.getAttribute('position'), col = new Float32Array(p.count * 3), v = new Vector3();
  const ico = new IcosahedronGeometry(1, 0).getAttribute('position'), centres: Vector3[] = [];
  for (let i = 0; i < ico.count; i++) { const c = new Vector3().fromBufferAttribute(ico, i).normalize(); if (!centres.some((o) => o.distanceTo(c) < 0.1)) centres.push(c); }
  const white = new Color('#f7f8fa'), dark = new Color('#101828'), accent = new Color('#ff4d2e'), out = new Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let a = 9, b = 9, idx = 0; centres.forEach((c, k) => { const d = v.distanceTo(c); if (d < a) { b = a; a = d; idx = k; } else if (d < b) b = d; });
    out.copy(a < 0.36 ? (idx % 4 === 0 ? accent : dark) : white); if (a >= 0.36 && b - a < 0.035) out.multiplyScalar(0.72);
    col.set([out.r, out.g, out.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  const m = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })); m.castShadow = true;
  return m;
}

export function blobShadow(r: number, opacity: number): Mesh {
  const g = new CircleGeometry(r, 24); g.rotateX(-Math.PI / 2);
  const col = new Float32Array(g.getAttribute('position').count * 4); for (let i = 0; i < col.length / 4; i++) col[i * 4 + 3] = i === 0 ? 1 : 0;
  g.setAttribute('color', new BufferAttribute(col, 4));
  const m = new Mesh(g, new MeshBasicMaterial({ color: '#000000', vertexColors: true, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.y = 0.012; m.renderOrder = 1;
  return m;
}

const N = 22;
/** Camera-facing ribbon behind a fast ball. */
export class Trail {
  readonly mesh: Mesh;
  private readonly pts = Array.from({ length: N }, () => new Vector3()); private n = 0; private fade = 0;
  constructor() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(N * 6), 3));
    const c = new Float32Array(N * 6), idx: number[] = []; for (let i = 0; i < N; i++) { const a = (1 - i / (N - 1)) ** 2 * 0.5; c.fill(a, i * 6, i * 6 + 6); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('color', new BufferAttribute(c, 3)); g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, opacity: 0.8 })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  reset(): void { this.n = 0; this.fade = 0; this.mesh.visible = false; }
  update(ball: BallState, cam: Camera, dt: number): void {
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z), want = speed > 9 ? 1 : 0;
    this.fade += (want - this.fade) * Math.min(1, dt * 14);
    if (!want && this.fade < 0.02) { this.n = 0; this.mesh.visible = false; return; }
    const last = this.pts.pop()!; last.set(ball.pos.x, ball.pos.y, ball.pos.z); this.pts.unshift(last); this.n = Math.min(N, this.n + 1);
    const a = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, this.n - 1)]!, q = this.pts[Math.min(i + 1, this.n - 1)]!;
      side.subVectors(p, q).cross(view.subVectors(cam.position, p)); const w = BALL_R * 0.85 * (1 - i / N) * this.fade; if (side.lengthSq() < 1e-9) side.set(0, 0, 0); else side.normalize().multiplyScalar(w);
      a.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z); a.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
    }
    a.needsUpdate = true; this.mesh.visible = this.n > 2;
  }
}
const side = new Vector3(), view = new Vector3();
