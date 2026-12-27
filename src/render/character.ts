import { Bone, FrontSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, type BufferGeometry, type CanvasTexture, type Material } from 'three';
import type { Art, Finish, GearKind } from '../core/cards/art';
import { BONES } from '../core/rig';
import type { Kit, Look } from '../core/roster';
import type { BoneName, Pose } from '../core/types';
import { paintPlayer } from './atlas';
import { buildBody } from './body';
import { EYE, HEAD_H, HEAD_Y0, HINGE, jawTurn } from './face';
import { buildGear, type Mat } from './gear';
import { buildHair } from './hair';
import { OwnHands } from './ownHands';
import { paintSurface, type Surface } from './surface';

export interface CharacterSpec { look: Look; kit: Kit; number: number; name: string; sponsor: string; keeper: boolean; art?: Art | undefined }

/** Costume that leaves the hair free. */
const BARE: ReadonlySet<GearKind> = new Set<GearKind>(['tie', 'glasses', 'headband', 'bigBeard', 'eyePatch', 'scarf', 'shoulderPlates', 'cape', 'collar', 'wings', 'tail', 'bandages', 'manyArms', 'halo', 'topknot', 'drums']);
/** Loose parts trail the body; the part nearest the hem swings most. */
const CLOTH = (w: string) => `#include <skinning_vertex>\ntransformed += uLag * loose * loose * (0.7 + 0.3 * sin(position.x * ${w} + position.y * 23.0));`;
/** Lids turn around the eyeball, the lower jaw around its joint in front of the ear. */
const FACE = `#include <begin_vertex>
  if (face.x != 0.0) { float a = uFace.x * face.x, s = sin(a), c = cos(a); vec2 o = vec2(${(HEAD_Y0 + EYE.f * HEAD_H).toFixed(5)}, ${EYE.z.toFixed(5)}), d = transformed.yz - o; transformed.yz = o + vec2(c * d.x - s * d.y, s * d.x + c * d.y); }
${jawTurn('face.y', HINGE, 0)}`;
/** Bodies that are not made of flesh. `p` is the resting position in metres. */
const FINISH: Readonly<Record<Exclude<Finish, 'skin' | 'bone'>, string>> = {
  metal: 'vec2 q = fract(vRest.xy * 14.0); float seam = step(0.045, q.x) * step(0.045, q.y); diffuseColor.rgb *= 0.72 + 0.28 * seam;',
  stone: 'float n = hsh(floor(vRest * 90.0)) * 0.35 + hsh(floor(vRest * 24.0)) * 0.4; float crack = smoothstep(0.035, 0.0, abs(sin(vRest.x * 23.0 + sin(vRest.y * 17.0) * 2.2) * sin(vRest.y * 19.0 + sin(vRest.z * 21.0) * 2.0))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.35) * (0.72 + n * 0.55) * (1.0 - 0.55 * crack);',
  fur: 'float n = hsh(floor(vRest * vec3(260.0, 90.0, 260.0))); diffuseColor.rgb *= mix(1.0, 0.8 + 0.36 * n, furry);',
  cosmos: 'float s = hsh(floor(vRest * 85.0)); float neb = 0.5 + 0.5 * sin(vRest.y * 9.0 + sin(vRest.x * 11.0) * 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.14, 0.62), neb * 0.35); totalEmissiveRadiance += vec3(0.75, 0.9, 1.0) * step(0.987, s) * 1.6 + vec3(0.1, 0.05, 0.28) * neb;',
};

/** A player on screen: one skinned mesh driven directly by core poses. */
export class Character {
  readonly root = new Group();
  /** Includes every appearance input, including temporary kit overrides and costume gear. */
  readonly appearanceKey: string;
  readonly mesh: SkinnedMesh<BufferGeometry, MeshStandardMaterial>;
  /** what a keeper sees of themselves */
  readonly own: OwnHands | null;
  private readonly gear: SkinnedMesh<BufferGeometry, Material>[] = [];
  private readonly hair: Mesh<BufferGeometry, Material> | null;
  private readonly bones: Bone[];
  private readonly map: CanvasTexture; private readonly surface: Surface | null;
  /** how the loose cloth lags behind the body, metres */
  private readonly lag = { value: new Vector3() };
  /** x: lids shut 0..1, y: mouth open 0..1 */
  private readonly face = { value: new Vector2() };
  /** 0..1 how loud the player shouts; the mouth follows */
  shout = 0;
  private nextBlink = 1 + Math.random() * 3;
  private readonly was = new Vector3(); private readonly speed = new Vector3(); private started = false;

  constructor(spec: CharacterSpec, detail: 'high' | 'low') {
    this.appearanceKey = JSON.stringify(spec);
    const gear = spec.art?.gear ?? [], hat = gear.some(([kind]) => !BARE.has(kind)), headless = spec.art?.headless ?? false;
    const geometry = buildBody({ look: spec.look, keeper: spec.keeper, detail, headless, hat });
    this.map = paintPlayer(spec.kit, spec.look, spec.number, spec.name, spec.sponsor);
    this.surface = detail === 'high' ? paintSurface(spec.look, spec.keeper, spec.number) : null;
    const finish = spec.art?.finish ?? 'skin';
    const material = new MeshStandardMaterial({ map: this.map, vertexColors: true, roughness: this.surface ? 1 : 0.72, metalness: 0, side: FrontSide, ...(this.surface ? { normalMap: this.surface.normal, normalScale: new Vector2(0.9, 0.9), roughnessMap: this.surface.rough } : {}) });
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uLag = this.lag; sh.uniforms.uFace = this.face;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float loose; attribute vec2 face; uniform vec2 uFace; uniform vec3 uLag; varying vec3 vRest;')
        .replace('#include <skinning_vertex>', CLOTH('31.0')).replace('#include <begin_vertex>', `${FACE}\nvRest = position;`);
      if (finish !== 'skin' && finish !== 'bone') sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; float hsh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float furry = step(0.5, vMapUv.x) * step(vMapUv.y, 0.375) * step(0.25, vMapUv.y); ${FINISH[finish]} }`);
      if (finish === 'metal') sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.55;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.34;');
      if (finish !== 'skin') return;
      // Light scatters inside skin: its shadow edge is soft and red, cloth and boots keep a hard one.
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float skin = smoothstep(0.02, 0.12, diffuseColor.r - diffuseColor.b) * smoothstep(0.0, 0.05, diffuseColor.r - diffuseColor.g) * (1.0 - smoothstep(0.55, 0.75, roughnessFactor));
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        reflectedLight.indirectDiffuse += skin * diffuseColor.rgb * vec3(0.16, 0.055, 0.035) + rim * diffuseColor.rgb * 0.2;`);
    };
    material.customProgramCacheKey = () => `body-${finish}`;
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
    this.own = spec.keeper ? new OwnHands(geometry, material) : null; this.own?.addTo(this.root);
    for (const [mat, g] of buildGear(gear, detail)) this.dress(mat, g, detail);
    this.hair = detail === 'high' && !hat && !headless ? buildHair(spec.look, this.face) : null; if (this.hair) this.bone('head').add(this.hair);
  }

  /** Costume parts share the skeleton, so they move with every pose. */
  private dress(mat: Mat, g: BufferGeometry, detail: 'high' | 'low'): void {
    const m = mat === 'glow' ? new MeshBasicMaterial({ vertexColors: true }) : new MeshStandardMaterial({ vertexColors: true, roughness: mat === 'metal' ? 0.32 : mat === 'fur' ? 1 : 0.78, metalness: mat === 'metal' ? (detail === 'high' ? 0.75 : 0.3) : 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLag = this.lag; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float loose; uniform vec3 uLag;').replace('#include <skinning_vertex>', CLOTH('9.0'));
      if (mat === 'fur') sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0) * diffuseColor.rgb * 0.45;');
    };
    m.customProgramCacheKey = () => `gear-${mat}`;
    const mesh = new SkinnedMesh<BufferGeometry, Material>(g, m);
    mesh.bind(this.mesh.skeleton, new Matrix4()); mesh.castShadow = mat !== 'glow'; mesh.receiveShadow = mat !== 'glow'; mesh.frustumCulled = false; mesh.boundingSphere = new Sphere(new Vector3(), 100);
    this.gear.push(mesh); this.root.add(mesh);
  }

  apply(pose: Pose): void {
    this.bones[0]!.position.set(...pose.root); this.bones[0]!.scale.setScalar(pose.scale);
    BONES.forEach((b, i) => { const q = pose.rot[b.name]; this.bones[i]!.quaternion.set(q[0], q[1], q[2], q[3]); });
  }

  /** Call once per drawn frame with the time shown on screen. */
  swing(dt: number): void {
    if (dt <= 0) return;
    this.live(dt);
    const p = this.bones[0]!.position, k = Math.min(1, dt * 9);
    if (!this.started || p.distanceTo(this.was) > 1) { this.started = true; this.was.copy(p); this.lag.value.set(0, 0, 0); this.speed.set(0, 0, 0); return; }
    tmp.copy(p).sub(this.was).divideScalar(dt); this.was.copy(p); this.speed.lerp(tmp, k);
    this.lag.value.copy(this.speed).multiplyScalar(-0.016).clampLength(0, 0.05);
  }

  /** Blinks every few seconds; the mouth opens and shuts with the shout. */
  private live(dt: number): void {
    const f = this.face.value; this.nextBlink -= dt; if (this.nextBlink < -0.16) this.nextBlink = 1.4 + Math.random() * 4.2;
    f.x = this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.16) * Math.PI) : this.shout * 0.28;
    this.time += dt; f.y += (this.shout * (0.78 + 0.22 * Math.sin(this.time * 9)) - f.y) * Math.min(1, dt * 14);
  }
  private time = 0;
  /** For stills: a face that holds an expression. */
  express(lids: number, mouth: number): void { this.face.value.set(lids, mouth); }

  bone(name: BoneName): Bone { return this.bones[BONES.findIndex((b) => b.name === name)]!; }

  /** First-person fading: 0 hides the body completely. */
  set opacity(v: number) {
    const solid = v >= 0.995;
    for (const mesh of [this.mesh, ...this.gear, ...(this.hair ? [this.hair] : [])]) {
      const m = mesh.material;
      mesh.visible = v > 0.01;
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
      m.opacity = v;
    }
  }

  /** Keep the expensive mesh and textures, but not the expression or movement from the last kick. */
  resetForKick(): void {
    this.root.visible = true; this.opacity = 1;
    this.started = false; this.was.set(0, 0, 0); this.speed.set(0, 0, 0); this.lag.value.set(0, 0, 0);
    this.shout = 0; this.face.value.set(0, 0); this.time = 0; this.nextBlink = 1 + Math.random() * 3;
    this.own?.reset();
  }

  dispose(): void { this.own?.dispose(); this.hair?.geometry.dispose(); this.hair?.material.dispose(); for (const g of this.gear) { g.geometry.dispose(); g.material.dispose(); } this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); this.surface?.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}

const tmp = new Vector3();
