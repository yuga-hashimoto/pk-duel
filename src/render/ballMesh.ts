import { AdditiveBlending, BufferAttribute, CircleGeometry, DoubleSide, BufferGeometry, IcosahedronGeometry, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Camera } from 'three';
import { BALL_R } from '../core/constants';
import type { BallState } from '../core/types';

/** Match ball: twelve rounded panels, welded seams and a fine grain, computed per pixel so they stay crisp in close-ups. */
export function ballMesh(high: boolean): Mesh {
  const g = new IcosahedronGeometry(BALL_R, high ? 24 : 9), v = new Vector3();
  const ico = new IcosahedronGeometry(1, 0).getAttribute('position'), centres: Vector3[] = [];
  for (let i = 0; i < ico.count; i++) { v.fromBufferAttribute(ico, i).normalize(); if (!centres.some((o) => o.distanceTo(v) < 0.1)) centres.push(v.clone()); }
  const mat = new MeshStandardMaterial({ roughness: 0.36, envMapIntensity: 0.9 });
  const accent = { value: new Color(0x0d52bf) }; mat.userData.accent = accent;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAccent = accent; sh.uniforms.uC = { value: centres };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall; uniform vec3 uC[12]; uniform vec3 uAccent; ').replace('#include <map_fragment>', `
      vec3 n0 = normalize(vBall); float near = 9.0, next = 9.0; int id = 0;
      for (int i = 0; i < 12; i++) { float d = distance(n0, uC[i]); if (d < near) { next = near; near = d; id = i; } else if (d < next) next = d; }
      vec3 ax = normalize(cross(uC[id], abs(uC[id].y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), ay = cross(uC[id], ax);
      float ang = atan(dot(n0, ay), dot(n0, ax)), star = 0.29 + 0.045 * cos(ang * 3.0), px = fwidth(near) * 0.8 + 0.002;
      float inkA = 1.0 - smoothstep(star - px, star + px, near), ring = smoothstep(star - 0.075 - px, star - 0.075 + px, near);
      vec3 ink = id == 0 || id == 4 || id == 8 ? vec3(0.86, 0.09, 0.03) : vec3(0.012, 0.03, 0.09);
      vec3 base = mix(vec3(0.86, 0.87, 0.88), mix(ink, uAccent, ring * 0.5), inkA);
      float seam = 1.0 - smoothstep(0.004, 0.022, next - near);
      diffuseColor.rgb = base * (1.0 - 0.5 * seam);`);
  };
  const m = new Mesh(g, mat); m.castShadow = true;
  return m;
}

/** Just above the tips of the grass. */
export const SHADOW_Y = 0.026;
export function blobShadow(r: number, opacity: number): Mesh {
  const g = new CircleGeometry(r, 24); g.rotateX(-Math.PI / 2);
  const col = new Float32Array(g.getAttribute('position').count * 4); for (let i = 0; i < col.length / 4; i++) col[i * 4 + 3] = i === 0 ? 1 : 0;
  g.setAttribute('color', new BufferAttribute(col, 4));
  const m = new Mesh(g, new MeshBasicMaterial({ color: '#000000', vertexColors: true, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.y = SHADOW_Y; m.renderOrder = 1;
  return m;
}

const N = 9;
/** The blur a camera sees behind a fast ball: short and faint. */
export class Trail {
  readonly mesh: Mesh;
  private readonly pts = Array.from({ length: N }, () => new Vector3()); private n = 0; private fade = 0;
  constructor() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(N * 6), 3));
    const c = new Float32Array(N * 6), idx: number[] = []; for (let i = 0; i < N; i++) { const a = (1 - i / (N - 1)) ** 1.6 * 0.2; c.fill(a, i * 6, i * 6 + 6); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('color', new BufferAttribute(c, 3)); g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, opacity: 0.8 })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  reset(): void { this.n = 0; this.fade = 0; this.mesh.visible = false; }
  update(ball: BallState, cam: Camera, dt: number): void {
    // A still redraw may change the camera, but must not add a fictitious
    // point to the recorded trail or advance its fade.
    if(Number.isFinite(dt)&&dt>0){
      const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z), want = speed > 9 ? 1 : 0;
      this.fade += (want - this.fade) * Math.min(1, dt * 14);
      if (!want && this.fade < 0.02) { this.n = 0; this.mesh.visible = false; return; }
      const last = this.pts.pop()!; last.set(ball.pos.x, ball.pos.y, ball.pos.z); this.pts.unshift(last); this.n = Math.min(N, this.n + 1);
    }
    if(!this.n)return;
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

