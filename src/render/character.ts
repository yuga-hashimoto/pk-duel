import { Bone, FrontSide, Group, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type CanvasTexture } from 'three';
import { BONES } from '../core/rig';
import type { Kit, Look } from '../core/roster';
import type { BoneName, Pose } from '../core/types';
import { paintPlayer } from './atlas';
import { buildBody } from './body';

export interface CharacterSpec { look: Look; kit: Kit; number: number; name: string; sponsor: string; keeper: boolean }

/** A player on screen: one skinned mesh driven directly by core poses. */
export class Character {
  readonly root = new Group();
  readonly mesh: SkinnedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly bones: Bone[];
  private readonly map: CanvasTexture;

  constructor(spec: CharacterSpec, detail: 'high' | 'low') {
    const geometry = buildBody({ look: spec.look, keeper: spec.keeper, detail });
    this.map = paintPlayer(spec.kit, spec.look, spec.number, spec.name, spec.sponsor);
    const material = new MeshStandardMaterial({ map: this.map, roughness: 0.72, metalness: 0, side: FrontSide });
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
    this.bones[0]!.position.set(...pose.root);
    BONES.forEach((b, i) => { const q = pose.rot[b.name]; this.bones[i]!.quaternion.set(q[0], q[1], q[2], q[3]); });
  }

  bone(name: BoneName): Bone { return this.bones[BONES.findIndex((b) => b.name === name)]!; }

  /** First-person fading: 0 hides the body completely. */
  set opacity(v: number) {
    const m = this.mesh.material, solid = v >= 0.995;
    this.mesh.visible = v > 0.01;
    if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
    m.opacity = v;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
