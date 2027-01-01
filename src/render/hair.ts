import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3, type Vector2 } from 'three';
import { smooth as sm } from '../core/mathx';
import { BONES } from '../core/rig';
import type { Look } from '../core/roster';
import { beardMask, beardStyleOf, faceOf, hairLift, hairMask, hairTone, HINGE, jawTurn, jawWeight, partSide, skull } from './face';

/** Part of the thickness that is modelled solid; the strands grow out of it. */
export const SOLID = 0.45;
const LAYERS = 11;
/** Resting position of the head joint. */
const JOINT = (() => { const p = new Vector3(0, 0.95, 0); let b = BONES.find((x) => x.name === 'head'); while (b?.parent) { p.add(new Vector3(...b.offset)); b = BONES.find((x) => x.name === b!.parent); } return p; })();

/**
 * Hair and beard as strands: thin shells over the scalp in which every strand is a dot that gets narrower and ends at its own height.
 * One draw call, only for heads seen from close by. Null for shaved heads and under hats.
 */
export function buildHair(look: Look, face: { value: Vector2 }): InstancedMesh<BufferGeometry, MeshStandardMaterial> | null {
  const F = faceOf(look), rows = look.style === 'cornrows', A = rows ? 104 : 56, N = rows ? 21 : 40, pos: number[] = [], tone: number[] = [], base0 = new Color(look.hair), mixed = new Color(), grow: number[] = [], cell: number[] = [], thick: number[] = [], jaw: number[] = [], nor: number[] = [], idx: number[] = [];
  const at = (a: number, f: number) => skull(a, f, F), e = 0.012;
  const patch = (a0: number, a1: number, f0: number, f1: number, cols: number, rows: number, spec: (a: number, f: number) => readonly [solid: number, length: number, cover: number], lie: (a: number, f: number) => Vector3, fine = 1, dyed = true) => {
    const base = pos.length / 3; let any = false;
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) {
      const a = a0 + ((a1 - a0) * i) / cols, f = f0 + ((f1 - f0) * r) / rows, p = at(a, f), [solid, len, cover] = spec(a, f);
      const du = at(a + e, f).sub(at(a - e, f)), dv = at(a, Math.min(0.9985, f + e)).sub(at(a, f - e)), n = du.cross(dv).normalize();
      if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.set(0, 1, 0);
      any ||= cover > 0.02;
      p.addScaledVector(n, solid).sub(JOINT); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      const way = n.clone().add(lie(a, f)).normalize().multiplyScalar(len); grow.push(way.x, way.y, way.z);
      // Strand cells keep their size over the crown, where the columns run together.
      const R = 86 * Math.sqrt(Math.max(0.05, 1 - Math.max(0, (f - 0.55) / 0.47) ** 2)); cell.push(a * R * fine, f * 238 * fine);
      const [col, k] = dyed ? hairTone(look, a, f) : [look.hair, 0]; mixed.copy(base0); if (k > 0) mixed.lerp(new Color(col), k); tone.push(mixed.r, mixed.g, mixed.b); thick.push(cover); jaw.push(jawWeight(a, f));
    }
    if (any) for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const a = base + r * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      if (Math.max(thick[a]!, thick[b]!, thick[c]!, thick[d]!) > 0.02) idx.push(a, b, c, b, d, c);
    }
  };
  const S = look.style, short = S === 'crop' || S === 'fade' || S === 'buzz' || S === 'cornrows', curly = S === 'curly' || S === 'afro' || S === 'locs', side = partSide(look);
  /** which way the strands of this style fall at a point */
  const lie = (a: number, f: number): Vector3 => {
    const front = Math.max(0, Math.cos(a)), top = sm(0.7, 0.95, f), down = -0.75 * (1 - top) - 0.1, x = Math.sign(Math.sin(a));
    if (curly) return new Vector3(0, 0, 0);
    switch (S) {
      case 'long': return new Vector3(0.18 * top, down, -1.1 * top - 0.5);
      case 'mohawk': return new Vector3(0.18 * top, down, -0.2);
      case 'slick': case 'bun': case 'receding': case 'cornrows': return new Vector3(0, down * 0.6, -1.2 * top - 0.35);
      case 'sidePart': case 'undercut': return new Vector3(-side * 1.1 * top, down, 0.1 * front * top);
      case 'quiff': return new Vector3(-side * 0.3 * top, down * (1 - front) + 0.5 * front * top, -0.5 * top);
      case 'curtain': return new Vector3(x * 0.9 * top, -0.6, 0.25 * front);
      case 'bowl': return new Vector3(0, -0.9, 0.45 * front);
      case 'bob': case 'mullet': return new Vector3(0, -1, -0.35);
      case 'messy': return new Vector3(Math.sin(a * 5 + f * 23), down + 0.5 * Math.sin(f * 31 + a), Math.cos(a * 9 - f * 13));
      default: return new Vector3(0.18 * top, down, (0.55 * front - 0.35) * top);
    }
  };
  if (S !== 'shaved') patch(-Math.PI, Math.PI, 0.2, 0.9985, A, N, (a, f) => {
    const lift = hairLift(look, a, f), m = hairMask(look, a, f); return [lift * SOLID - 0.0004, Math.max(0.0016 * m, lift * (1 - SOLID) * (curly ? 1.35 : short ? 1.25 : 0.9)), m];
  }, lie);
  const cut = beardStyleOf(look);
  if (look.beard > 0.1 && cut !== 'stubble') patch(-1.7, 1.7, 0.012, 0.33, 40, 22, (a, f) => { const m = beardMask(a, f, cut); return [(look.beard > 0.4 ? m * 0.0045 * look.beard : 0) - 0.0002, m * (0.0008 + 0.0032 * look.beard), m ** 1.6 * (cut === 'full' ? 0.1 + 0.34 * look.beard : 0.3 + 0.3 * look.beard)]; }, () => new Vector3(0, -0.9, 0.1), cut === 'full' || cut === 'chops' ? 1.7 : 2.6, false);
  if (!idx.length) return null;
  const g = new BufferGeometry(), put = (name: string, v: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(v), n));
  put('position', pos, 3); put('normal', nor, 3); put('grow', grow, 3); put('cell', cell, 2); put('cover', thick, 1); put('jaw', jaw, 1); put('color', tone, 3); g.setIndex(idx);
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: S === 'afro' ? 0.95 : curly ? 0.75 : S === 'slick' ? 0.36 : 0.52 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFace = face;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 grow; attribute vec2 cell; attribute float cover; attribute float jaw; uniform vec2 uFace; varying vec2 vCell; varying float vCover; varying float vUp; varying vec3 vLie;')
      .replace('#include <begin_vertex>', `float up = (float(gl_InstanceID) + 0.4) / ${LAYERS}.0; vec3 transformed = position + grow * up; ${jawTurn('jaw', HINGE - JOINT.y, -JOINT.z)} vCell = cell; vCover = cover; vUp = up; vLie = normalMatrix * normalize(grow + vec3(0.0, -0.0001, 0.0));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vCell; varying float vCover; varying float vUp; varying vec3 vLie;
      float strandHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${curly ? 'vec2 at = vCell * 0.62 + vec2(sin(vUp * 6.0 + vCell.y * 0.5), cos(vUp * 6.0 + vCell.x * 0.5)) * 0.5;' : 'vec2 at = vec2(vCell.x * 1.5, vCell.y * 0.62) + vec2(sin(vCell.y * 0.24 + vCell.x * 0.05) * 1.6, vUp * 0.9);'}
      vec2 id = floor(at), in1 = fract(at) - 0.5; float rnd = strandHash(id), far = clamp(length(fwidth(at)) - 0.4, 0.0, 1.0);
      float tall = (0.45 + 0.55 * rnd) * smoothstep(0.0, 0.35, vCover), dot1 = 1.0 - smoothstep(0.62, 0.72, length(in1) + vUp * 0.42);
      // Too far away to tell strands apart: thin out with height instead.
      if (vUp > tall || strandHash(id + 7.3) > vCover * 2.2 || mix(dot1, 1.0, far) < 0.5) discard;
      diffuseColor.rgb = diffuseColor.rgb * mix(vec3(0.46, 0.36, 0.34), vec3(1.12), vUp) * (0.72 + 0.56 * strandHash(id + 3.1)); // darker and redder at the root`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(normal + (strandHash(id + 1.7) - 0.5) * 0.55 * normalize(cross(normal, vLie) + 1e-4));`);
  };
  m.customProgramCacheKey = () => `hair-${curly ? 'curly' : 'straight'}`;
  const mesh = new InstancedMesh(g, m, LAYERS), one = new Matrix4(); for (let i = 0; i < LAYERS; i++) mesh.setMatrixAt(i, one);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}
