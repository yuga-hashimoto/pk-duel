import { BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3, type Material, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { clamp, lerp } from '../core/mathx';
import { BONES } from '../core/rig';
import type { Vec2 } from '../core/types';

/** What the keeper sees of themselves. */
export interface Own {
  /** 0 hidden .. 1 in the picture */
  show: number;
  /** shoulders towards world +x, metres; hips down, 0..1 */
  lean: number; drop: number;
  /** where the dive goes, world metres; null while waiting */
  to: Vec2 | null;
}
/** layer that only this camera draws */
export const HANDS = 1;
/** wrist to elbow, metres */
const FOREARM = 0.255;

/** The keeper's own gloves in front of the long lens that watches the taker. They move the moment a dive is asked for, long before the body has left the ground. */
export class OwnHands {
  private readonly eyes = new PerspectiveCamera(60, 1, 0.05, 6); private readonly arms = new Group();
  private readonly geometry: BufferGeometry[] = []; private readonly material: MeshStandardMaterial;
  private time = 0; private reach = 0; private lean = 0; private readonly to: Vec2 = { x: 0, y: 1 };

  constructor(body: BufferGeometry, material: MeshStandardMaterial) {
    this.material = new MeshStandardMaterial().copy(material); this.material.onBeforeCompile = material.onBeforeCompile; this.material.customProgramCacheKey = material.customProgramCacheKey;
    for (const s of ['L', 'R']) { const g = forearm(body, s), m = new Mesh<BufferGeometry, Material>(g, this.material); m.matrixAutoUpdate = false; m.frustumCulled = false; m.layers.set(HANDS); this.geometry.push(g); this.arms.add(m); }
    this.eyes.layers.set(HANDS); this.eyes.add(this.arms); this.arms.visible = false;
  }
  addTo(o: Object3D): void { o.add(this.eyes); }

  draw(r: WebGLRenderer, scene: Scene, o: Own, from: PerspectiveCamera, dt: number): void {
    this.arms.visible = o.show > 0.02; if (!this.arms.visible) { this.reach = 0; return; }
    const { eyes } = this, tall = from.aspect < 1; this.time += dt;
    eyes.position.copy(from.position); eyes.quaternion.copy(from.quaternion); eyes.aspect = from.aspect; eyes.fov = tall ? 74 : 46; eyes.updateProjectionMatrix();
    if (o.to) Object.assign(this.to, o.to);
    this.reach += ((o.to ? 1 : 0) - this.reach) * (1 - Math.exp(-dt * 16)); this.lean += (o.lean - this.lean) * (1 - Math.exp(-dt * 20));
    this.arms.children.forEach((m, i) => this.place(m, i ? 1 : -1, o, tall)); eyes.updateMatrixWorld(true);
    const { autoUpdate } = r.shadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false; r.clearDepth(); r.render(scene, eyes); r.autoClear = true; r.shadowMap.autoUpdate = autoUpdate;
  }

  /** `q`: -1 the glove on the left of the picture. World +x is on the left as well. */
  private place(m: Object3D, q: number, o: Own, tall: boolean): void {
    const k = this.reach, b = Math.sin(this.time * 2.1 + q) * 0.008, w = tall ? 0.235 : 0.44, h = tall ? -0.5 : -0.34, side = clamp(this.to.x / 3, -1, 1), up = clamp(this.to.y / 2.2, 0, 1);
    const spread = tall ? 0.19 : 0.55, x = lerp(q * w - this.lean * 0.5, -side * spread + q * 0.085, k), y = lerp(h + b - o.drop * 0.03, lerp(tall ? -0.46 : -0.32, tall ? 0.02 : 0.1, up), k), out = (1 - o.show) * 0.5;
    hand.set(x, y - out, -1); elbow.set(lerp(q * (w + 0.06) - this.lean * 0.4, -side * spread * 0.2 + q * 0.12, k), hand.y - 0.6, lerp(-0.78, -0.72, k));
    along.copy(hand).sub(elbow).normalize(); elbow.copy(hand).addScaledVector(along, -FOREARM);
    // Palms to the taker: the back of the glove faces the eyes, the thumbs point inwards.
    back.set(0, 0, 1).addScaledVector(along, -along.z).normalize(); thumb.crossVectors(along, back);
    m.matrix.makeBasis(q < 0 ? along : along.clone().negate(), back, q < 0 ? thumb : thumb.clone().negate()).setPosition(elbow); m.matrixWorldNeedsUpdate = true;
  }
  /** A previous dive must not carry through the cut into the next kick. */
  reset(): void { this.time = this.reach = this.lean = 0; this.to.x = 0; this.to.y = 1; this.arms.visible = false; }
  dispose(): void { this.geometry.forEach((g) => g.dispose()); this.material.dispose(); this.eyes.removeFromParent(); }
}
const hand = new Vector3(), elbow = new Vector3(), along = new Vector3(), back = new Vector3(), thumb = new Vector3();

/** One arm of the body from the elbow down, with the elbow at the origin and the arm along the x axis as in the resting pose. */
function forearm(body: BufferGeometry, side: string): BufferGeometry {
  const at = new Vector3(0, 0.95, 0), chain: number[] = [BONES.findIndex((b) => b.name === `foreArm${side}`)];
  for (let b = BONES[chain[0]!]!; b.parent; b = BONES.find((x) => x.name === b.parent)!) at.add(new Vector3(...b.offset));
  const own = new Set([chain[0]!, BONES.findIndex((b) => b.name === `hand${side}`)]), si = body.getAttribute('skinIndex'), sw = body.getAttribute('skinWeight'), ix = body.index!, keep: number[] = [];
  const mine = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (own.has(si.getComponent(v, k))) w += sw.getComponent(v, k); return w > 0.5; };
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(mine)) keep.push(...t); }
  // Only the vertices in use: the rest of the body stays with the body.
  const to = new Map<number, number>(), out = new BufferGeometry(); for (const v of keep) if (!to.has(v)) to.set(v, to.size);
  for (const [n, a] of Object.entries(body.attributes)) { if (n.startsWith('skin')) continue; const c = a.clone(), arr = c.array.slice(0, to.size * a.itemSize); for (const [v, i] of to) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.array[v * a.itemSize + k]!; c.array = arr; Object.assign(c, { count: to.size }); out.setAttribute(n, c); }
  out.setIndex(keep.map((v) => to.get(v)!)); out.applyMatrix4(new Matrix4().makeTranslation(-at.x, -at.y, -at.z));
  // The sleeve goes on out of the picture, however far the arm is stretched.
  const p = out.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), short = 0.17 - Math.abs(x); if (short > 0) p.setX(i, x - Math.sign(at.x) * short * 3); }
  return out;
}
