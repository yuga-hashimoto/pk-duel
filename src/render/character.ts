import { Bone, FrontSide, Group, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, type BufferGeometry, type CanvasTexture } from 'three';
import { BONES } from '../core/rig';
import type { Kit, Look } from '../core/roster';
import type { BoneName, Pose } from '../core/types';
import { paintPlayer } from './atlas';
import { buildBody } from './body';
import { paintSurface, type Surface } from './surface';

export interface CharacterSpec { look: Look; kit: Kit; number: number; name: string; sponsor: string; keeper: boolean }

/** A player on screen: one skinned mesh driven directly by core poses. */
export class Character {
  readonly root = new Group();
  readonly mesh: SkinnedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly bones: Bone[];
  private readonly map: CanvasTexture; private readonly surface: Surface | null;
  /** how the loose cloth lags behind the body, metres */
  private readonly lag = { value: new Vector3() };
  private readonly was = new Vector3(); private readonly speed = new Vector3(); private started = false;

  constructor(spec: CharacterSpec, detail: 'high' | 'low') {
    const geometry = buildBody({ look: spec.look, keeper: spec.keeper, detail });
    this.map = paintPlayer(spec.kit, spec.look, spec.number, spec.name, spec.sponsor);
    this.surface = detail === 'high' ? paintSurface(spec.look, spec.keeper, spec.number) : null;
    const material = new MeshStandardMaterial({ map: this.map, vertexColors: true, roughness: this.surface ? 1 : 0.72, metalness: 0, side: FrontSide, ...(this.surface ? { normalMap: this.surface.normal, normalScale: new Vector2(0.9, 0.9), roughnessMap: this.surface.rough } : {}) });
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uLag = this.lag;
      // Loose cloth trails the body; the part nearest the hem swings most.
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float loose; uniform vec3 uLag;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += uLag * loose * loose * (0.7 + 0.3 * sin(position.x * 31.0 + position.y * 23.0));');
      // Light scatters inside skin: its shadow edge is soft and red, cloth and boots keep a hard one.
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float skin = smoothstep(0.02, 0.12, diffuseColor.r - diffuseColor.b) * smoothstep(0.0, 0.05, diffuseColor.r - diffuseColor.g) * (1.0 - smoothstep(0.55, 0.75, roughnessFactor));
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        reflectedLight.indirectDiffuse += skin * diffuseColor.rgb * vec3(0.16, 0.055, 0.035) + rim * diffuseColor.rgb * 0.2;`);
    };
    this.bones = BONES.map(() => new Bone());
    const at = new Map<BoneName, Vector3>(), inverse: Matrix4[] = [];
    BONES.forEach((b, i) => {
      const bone = this.bones[i]!, p = new Vector3(...b.offset);
      if (b.parent) { this.bones[BONES.findIndex((x) => x.name === b.parent)]!.add(bone); p.add(at.get(b.parent)!); bone.position.set(...b.offset); } else p.set(0, 0.95, 0);
      at.set(b.name, p); inverse.push(new Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    });
    this.mesh = new SkinnedMesh(geometry, material);
    this.mesh.add(this.bones[0]!);
    this.mesh.bind(new Skeleton(this.bones, inverse), new Matrix4());
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; this.mesh.boundingSphere = new Sphere(new Vector3(), 100);
    this.root.add(this.mesh);
  }

  apply(pose: Pose): void {
    this.bones[0]!.position.set(...pose.root); this.bones[0]!.scale.setScalar(pose.scale);
    BONES.forEach((b, i) => { const q = pose.rot[b.name]; this.bones[i]!.quaternion.set(q[0], q[1], q[2], q[3]); });
  }

  /** Call once per drawn frame with the time shown on screen. */
  swing(dt: number): void {
    if (dt <= 0) return;
    const p = this.bones[0]!.position, k = Math.min(1, dt * 9);
    if (!this.started || p.distanceTo(this.was) > 1) { this.started = true; this.was.copy(p); this.lag.value.set(0, 0, 0); this.speed.set(0, 0, 0); return; }
    tmp.copy(p).sub(this.was).divideScalar(dt); this.was.copy(p); this.speed.lerp(tmp, k);
    this.lag.value.copy(this.speed).multiplyScalar(-0.016).clampLength(0, 0.05);
  }

  bone(name: BoneName): Bone { return this.bones[BONES.findIndex((b) => b.name === name)]!; }

  /** First-person fading: 0 hides the body completely. */
  set opacity(v: number) {
    const m = this.mesh.material, solid = v >= 0.995;
    this.mesh.visible = v > 0.01;
    if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
    m.opacity = v;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); this.surface?.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}

const tmp = new Vector3();
