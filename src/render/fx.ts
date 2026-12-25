import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, NormalBlending, Points, ShaderMaterial, type PerspectiveCamera } from 'three';
import type { Fx } from '../core/cards/art';
import type { Vec3 } from '../core/types';

interface Style { colors: readonly string[]; /** 0 soft dot, 1 star, 2 leaf or petal, 3 streak, 4 ring, 5 blade of grass */ shape: number; size: number; life: number; spread: number; rise: number; drag: number; rate: number; glow: boolean; spin: number }
const S = (colors: string[], shape: number, size: number, life: number, spread: number, rise: number, drag: number, rate: number, glow = true, spin = 0): Style => ({ colors, shape, size, life, spread, rise, drag, rate, glow, spin });
/** what the ground throws up */
type Ground = 'turf' | 'spray';
export const STYLES: Readonly<Record<Exclude<Fx, 'none'> | Ground, Style>> = {
  fire: S(['#fff1a8', '#ffb52e', '#ff6a1a', '#d3200a'], 0, 0.3, 0.5, 0.7, 2.2, 3, 190),
  lightning: S(['#ffffff', '#fff27a', '#7fd4ff'], 3, 0.42, 0.2, 3.4, 0, 6, 170, true, 9),
  petals: S(['#ffd3e2', '#ff9ec0', '#ffffff'], 2, 0.13, 1.5, 0.9, -0.35, 2.2, 75, false, 5),
  stars: S(['#ffffff', '#bfe9ff', '#ffe9a8', '#b9a2ff'], 1, 0.2, 0.8, 0.9, 0.1, 2.6, 110, true, 2),
  smoke: S(['#cfd6e2', '#8d96a8', '#5a6070'], 0, 0.42, 0.9, 0.45, 0.6, 2.6, 80, false),
  ice: S(['#ffffff', '#c9f1ff', '#7fd4ff'], 1, 0.15, 0.95, 0.9, -0.8, 2.4, 120, true, 3),
  gold: S(['#fff3b8', '#ffd447', '#e09a12'], 1, 0.16, 0.8, 1, -0.6, 2.4, 130, true, 4),
  dark: S(['#c77dff', '#7b2cff', '#ff3b6b'], 0, 0.32, 0.6, 0.8, 0.9, 3, 120),
  bubbles: S(['#d6fbff', '#8be9ff', '#ffffff'], 4, 0.16, 1.1, 0.7, 0.9, 2.4, 70),
  turf: S(['#567f30', '#7ba648', '#33291a', '#9cc266', '#4a3b24'], 5, 0.05, 0.85, 0.5, 0, 1.1, 0, false, 9),
  spray: S(['#c4d2e2', '#8fa1b6', '#dfe8f2'], 0, 0.026, 0.6, 0.95, 0, 1.6, 0, false),
  leaves: S(['#a7e05f', '#5fb548', '#e9d14f'], 2, 0.15, 1.4, 1, -0.45, 2.2, 75, false, 6),
};
const MAX = 340;

/** One pool of sparks for the trail of a signature kick, a great save, or the entrance of a card. */
export class Sparks {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly pos = new Float32Array(MAX * 3); private readonly col = new Float32Array(MAX * 4); private readonly dat = new Float32Array(MAX * 3);
  private readonly vel = new Float32Array(MAX * 3); private readonly age = new Float32Array(MAX).fill(9); private readonly life = new Float32Array(MAX).fill(1); private readonly spin = new Float32Array(MAX); private readonly grow = new Float32Array(MAX);
  private readonly drag = new Float32Array(MAX); private readonly rise = new Float32Array(MAX); private readonly fall = new Float32Array(MAX);
  private next = 0; private owed = 0; private readonly tmp = new Color(); private readonly from: Vec3 = { x: 0, y: 0, z: 0 }; private running = false; private busy = false;

  constructor() {
    const g = new BufferGeometry(); for (const [n, a, k] of [['position', this.pos, 3], ['tint', this.col, 4], ['info', this.dat, 3]] as const) g.setAttribute(n, new BufferAttribute(a, k).setUsage(DynamicDrawUsage));
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uScale: { value: 500 } },
      vertexShader: 'attribute vec4 tint; attribute vec3 info; varying vec4 vT; varying vec2 vI; uniform float uScale; void main() { vT = tint; vI = info.yz; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(180.0, info.x * uScale / -p.z); }',
      fragmentShader: `varying vec4 vT; varying vec2 vI; void main() { if (vT.a < 0.004) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float c = cos(vI.y), s = sin(vI.y); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); float r = length(q), a;
        if (vI.x < 0.5) a = pow(max(0.0, 1.0 - r), 1.6); else if (vI.x < 1.5) a = max(0.0, 1.0 - r) * (0.35 + 1.4 * exp(-22.0 * min(abs(q.x), abs(q.y)))); else if (vI.x < 2.5) a = smoothstep(0.06, 0.0, abs(q.x) - 0.42 * (1.0 - q.y * q.y) * (0.75 + 0.25 * q.y)) * step(abs(q.y), 0.95);
        else if (vI.x < 3.5) { float z = q.x * 0.35 * sin(q.y * 9.0 + vI.y); a = smoothstep(0.16, 0.0, abs(q.x - z * 0.9 - 0.12 * sign(sin(q.y * 7.0)))) * smoothstep(1.0, 0.4, abs(q.y)); } else if (vI.x > 4.5) a = smoothstep(0.12, 0.0, abs(q.x - 0.2 * q.y * q.y) - 0.1 * (1.1 - q.y)) * step(abs(q.y), 0.95); else a = smoothstep(0.16, 0.0, abs(r - 0.78)) + 0.5 * smoothstep(0.2, 0.0, length(q - vec2(-0.3, 0.35)));
        gl_FragColor = vec4(vT.rgb, clamp(a, 0.0, 1.0) * vT.a); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 6; this.points.visible = false;
  }

  private emit(s: Style, x: number, y: number, z: number, push: number, k = 1, up = 0): void {
    const i = this.next; this.next = (i + 1) % MAX; const r = () => Math.random() - 0.5;
    this.pos.set([x + r() * 0.1, y + r() * 0.1, z + r() * 0.1], i * 3); this.vel.set([r() * 2 * s.spread * push, up ? up * (0.25 + Math.random()) : r() * 2 * s.spread * push, r() * 2 * s.spread * push], i * 3);
    this.age[i] = 0; this.life[i] = s.life * (0.6 + Math.random() * 0.7); this.spin[i] = r() * 2 * s.spin; this.grow[i] = s.size * k * (0.6 + Math.random() * 0.8); this.drag[i] = s.drag; this.rise[i] = s.rise; this.fall[i] = up ? 9.81 : 0;
    this.tmp.set(s.colors[Math.floor(Math.random() * s.colors.length)]!); this.col.set([this.tmp.r, this.tmp.g, this.tmp.b, 1], i * 4); this.dat.set([0, s.shape, Math.random() * 6.28], i * 3); this.busy = true;
  }
  private use(s: Style): void { this.points.material.blending = s.glow ? AdditiveBlending : NormalBlending; }

  /** `up`: metres per second at which it leaves the ground; 0 = to all sides */
  burst(kind: Fx | Ground, at: Vec3, n = 60, push = 3, up = 0): void { if (kind === 'none') return; const s = STYLES[kind]; this.use(s); for (let i = 0; i < n; i++) this.emit(s, at.x, at.y, at.z, push, 1.3, up); }
  /** Rises around a standing figure. */
  aura(kind: Fx, at: Vec3, dt: number): void { if (kind === 'none') return; const s = STYLES[kind]; this.use(s); this.owed += dt * s.rate * 0.6; for (; this.owed > 1; this.owed--) { const a = Math.random() * 6.28, r = 0.35 + Math.random() * 0.35; this.emit(s, at.x + Math.cos(a) * r, Math.random() * 1.9, at.z + Math.sin(a) * r, 0.5); } }
  /** Follows the ball; call every frame, with kind 'none' when there is no trail. */
  trail(kind: Fx, ball: Vec3, dt: number): void {
    if (kind !== 'none' && this.running && dt > 0) {
      const s = STYLES[kind], d = Math.hypot(ball.x - this.from.x, ball.y - this.from.y, ball.z - this.from.z); this.use(s); this.owed += dt * s.rate + d * 9;
      if (d < 3) for (let n = Math.min(24, Math.floor(this.owed)); n > 0; n--) { const u = Math.random(); this.emit(s, this.from.x + (ball.x - this.from.x) * u, this.from.y + (ball.y - this.from.y) * u, this.from.z + (ball.z - this.from.z) * u, 1); }
      this.owed %= 1;
    }
    this.running = kind !== 'none'; Object.assign(this.from, ball);
  }
  clear(): void { this.age.fill(9); this.col.fill(0); this.running = false; this.busy = true; this.owed = 0; }

  update(dt: number, camera: PerspectiveCamera, height: number): void {
    if (!this.busy) return;
    let alive = false;
    for (let i = 0; i < MAX; i++) {
      const u = (this.age[i]! += dt) / this.life[i]!;
      if (u >= 1) { this.col[i * 4 + 3] = 0; this.dat[i * 3] = 0; continue; }
      alive = true; const k = Math.exp(-this.drag[i]! * dt); if (this.fall[i]) { this.vel[i * 3 + 1]! -= this.fall[i]! * dt; if (this.pos[i * 3 + 1]! <= 0.03 && this.vel[i * 3 + 1]! < 0) this.vel.fill(0, i * 3, i * 3 + 3); } // thrown up, it falls and stays where it lands
      for (let j = 0; j < 3; j++) { this.vel[i * 3 + j]! *= k; this.pos[i * 3 + j]! += this.vel[i * 3 + j]! * dt; }
      this.pos[i * 3 + 1] = Math.max(0.03, this.pos[i * 3 + 1]! + this.rise[i]! * dt * Math.min(1, u * 3));
      this.col[i * 4 + 3] = Math.min(1, u * 8) * (1 - u) ** 1.2; this.dat[i * 3] = this.grow[i]! * (0.7 + 0.6 * u); this.dat[i * 3 + 2]! += this.spin[i]! * dt;
    }
    this.points.material.uniforms.uScale!.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const a of Object.values(this.points.geometry.attributes)) (a as BufferAttribute).needsUpdate = true;
    this.points.visible = this.busy = alive;
  }
}
