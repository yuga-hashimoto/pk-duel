import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CustomBlending, CylinderGeometry, DirectionalLight, DoubleSide, HalfFloatType, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { armFk } from '../core/motion/shooterMotion';
import { ANKLE_H, createPose, Fk, PoseBuilder } from '../core/pose';
import { BONES } from '../core/rig';
import type { Kit, Look } from '../core/roster';
import type { BoneName, Pose } from '../core/types';
import { AMBIENCES, type AmbienceName } from './ambience';
import { REGION, SIZE, type Region } from './atlas';
import { blurRadius } from './backdrop';
import { buildBody } from './body';
import { azimuthOf, hairMask } from './face';
import { hash } from './noise';

/** Where people stand while kicks are taken: both teams on the halfway line, the officials beside the goal, the other keeper waiting. */
const LINE = 52.9, SPACING = 0.74, TEAM = 9;
const SKINS = ['#e6b48c', '#8a5636', '#f0c8a4', '#5b3724', '#c98f66', '#d8a37b'], HAIRS = ['#17120f', '#2c1a10', '#0f0c0b', '#7a5128', '#3b2616', '#c09a55'];
const lookOf = (i: number): Look => ({ skin: SKINS[Math.floor(hash(i * 1.7 + 3) * 6)]!, hair: HAIRS[Math.floor(hash(i * 2.3 + 9) * 6)]!, style: (['crop', 'fade', 'crop', 'curly', 'shaved', 'long'] as const)[Math.floor(hash(i * 3.1) * 6)]!, face: i, beard: hash(i * 5.3) < 0.35 ? 0.7 : 0, build: 0.3 + hash(i * 4.1) * 0.5 });

/** Sets up a pose and returns it. */
function stand(f: (b: PoseBuilder) => void): Pose {
  const b = new PoseBuilder(); b.hipsPos.set(0, 0.93, 0);
  for (const s of ['L', 'R'] as const) { const k = s === 'L' ? 1 : -1; b.foot[s].set(0.13 * k, ANKLE_H, 0); b.kneePole[s].set(0.12 * k, 0, 1); armFk(b, s, 0.06, 0.12, 0.25); }
  f(b); return b.build(createPose());
}
const POSES = {
  /** arms over the shoulders of the neighbours */
  linked: () => stand((b) => { for (const [s, k] of [['L', 1], ['R', -1]] as const) { b.hand[s].set(0.66 * k, 1.44, -0.09); b.elbowPole[s].set(0, -1, -0.2); } }),
  /** first and last of the row: only one neighbour */
  linkedL: () => stand((b) => { b.hand.L.set(0.66, 1.44, -0.09); b.elbowPole.L.set(0, -1, -0.2); }),
  linkedR: () => stand((b) => { b.hand.R.set(-0.66, 1.44, -0.09); b.elbowPole.R.set(0, -1, -0.2); }),
  cheer: () => stand((b) => { b.hipsPos.y = 0.9; b.foot.L.z = -0.12; for (const [s, k] of [['L', 1], ['R', -1]] as const) { b.hand[s].set(0.42 * k, 2.02, 0.12); b.elbowPole[s].set(k, 0, -0.3); } b.headRot.setFromAxisAngle(new Vector3(1, 0, 0), -0.25); }),
  hips: () => stand((b) => { for (const [s, k] of [['L', 1], ['R', -1]] as const) { b.hand[s].set(0.2 * k, 1.0, 0.03); b.elbowPole[s].set(k, 0, -0.5); } }),
  rest: () => stand(() => undefined),
  /** hands behind the back, weight on one leg */
  official: () => stand((b) => { b.foot.R.set(-0.19, ANKLE_H, 0.05); for (const [s, k] of [['L', 1], ['R', -1]] as const) { b.hand[s].set(0.05 * k, 0.98, -0.19); b.elbowPole[s].set(k, 0, -0.6); } }),
  /** one knee on the ground, camera at the eye */
  photo: () => stand((b) => { b.hipsPos.set(0, 0.5, 0); b.foot.L.set(0.14, ANKLE_H, 0.3); b.foot.R.set(-0.13, 0.1, -0.36); b.kneePole.L.set(0.1, 1, 0.6); b.kneePole.R.set(-0.1, -0.4, 1); b.chestRot.setFromAxisAngle(new Vector3(1, 0, 0), 0.16); for (const [s, k] of [['L', 1], ['R', -1]] as const) { b.hand[s].set(0.07 * k, 1.17, 0.42); b.elbowPole[s].set(0.5 * k, -1, 0); } }),
} satisfies Record<string, () => Pose>;

const REST = (() => { const m = {} as Record<BoneName, Vector3>; for (const b of BONES) m[b.name] = b.parent ? new Vector3(...b.offset).add(m[b.parent]) : new Vector3(0, 0.95, 0); return m; })();

interface Person { look: Look; kit: Kit; keeper?: boolean; pose: Pose; cheer?: Pose; x: number; y?: number; z: number; yaw: number; size?: number; team?: number; detail: 'low' | 'far' }

/** Melts together what lies in the same few centimetres and has the same colour: fingers, laces and folds nobody can see from there. */
function thin(g: BufferGeometry, cell: number): BufferGeometry {
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), first = new Map<string, number>(), to: number[] = [], keep: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = uv.getX(i) * SIZE, y = (1 - uv.getY(i)) * SIZE, part = Object.values(REGION).findIndex(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh);
    const key = [part, pos.getX(i), pos.getY(i), pos.getZ(i)].map((v, k) => (k ? Math.round(v / cell) : v)).join(); let at = first.get(key); if (at === undefined) { at = keep.length; first.set(key, at); keep.push(i); } to.push(at);
  }
  const idx: number[] = [], seen = new Set<string>();
  for (let t = 0; t < g.index!.count; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => to[g.index!.getX(t + k)]!) as [number, number, number], key = [a, b, c].sort((p, q) => p - q).join(); if (a === b || b === c || a === c || seen.has(key)) continue; seen.add(key); idx.push(a, b, c); }
  const out = new BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) { const n = a.itemSize, o = new Float32Array(keep.length * n); keep.forEach((i, j) => { for (let k = 0; k < n; k++) o[j * n + k] = a.getComponent(i, k); }); out.setAttribute(name, new BufferAttribute(o, n)); }
  out.setIndex(idx); g.dispose(); return out;
}
/** From afar everybody has the same build; only near people get a body of their own. */
const FIGURES = new Map<number, BufferGeometry>();
function figure(p: Person): BufferGeometry {
  const body = () => buildBody({ look: p.look, keeper: p.keeper ?? false, detail: p.detail, hat: true }); if (p.detail !== 'far') return body();
  const cell = p.cheer ? 0.062 : 0.095, known = FIGURES.get(cell) ?? thin(body(), cell); FIGURES.set(cell, known); return known;
}
/** One person as plain triangles with painted corners: no skeleton, no texture. Good enough from twenty metres on. */
function bake(p: Person, seed: number): BufferGeometry {
  const g = figure(p), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), uv = g.getAttribute('uv'), ao = g.getAttribute('color'), n = pos.count;
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.yaw), size = p.size ?? 1, v = new Vector3(), s = new Vector3(), t = new Vector3();
  const solve = (pose: Pose) => {
    const fk = new Fk().update(pose), at = new Float32Array(n * 3), no = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      s.set(0, 0, 0); t.set(0, 0, 0);
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const b = BONES[si.getComponent(i, k)]!.name; s.addScaledVector(v.fromBufferAttribute(pos, i).sub(REST[b]).applyQuaternion(fk.rot[b]).add(fk.pos[b]), w); t.addScaledVector(v.fromBufferAttribute(nor, i).applyQuaternion(fk.rot[b]), w); }
      s.multiplyScalar(size).applyQuaternion(turn); at.set([s.x + p.x, s.y + (p.y ?? 0), s.z + p.z], i * 3); t.normalize().applyQuaternion(turn); no.set([t.x, t.y, t.z], i * 3);
    }
    return [at, no] as const;
  };
  const [at, no] = solve(p.pose), up = p.cheer ? solve(p.cheer)[0] : at, col = new Float32Array(n * 3), info = new Float32Array(n * 2), c = new Color();
  for (let i = 0; i < n; i++) {
    paint(p, uv.getX(i) * SIZE, (1 - uv.getY(i)) * SIZE, c); col.set([c.r * ao.getX(i), c.g * ao.getY(i), c.b * ao.getZ(i)], i * 3); info.set([p.team ?? 0, hash(seed * 7.7 + 1)], i * 2);
  }
  const out = new BufferGeometry(); for (const [name, a, k] of [['position', at, 3], ['normal', no, 3], ['cheer', up, 3], ['color', col, 3], ['info', info, 2]] as const) out.setAttribute(name, new BufferAttribute(a, k)); out.setIndex(g.index); if (p.detail !== 'far') g.dispose(); return out;
}
function paint(p: Person, x: number, y: number, c: Color): void {
  const hit = (Object.entries(REGION) as [Region, readonly [number, number, number, number]][]).find(([, [rx, ry, rw, rh]]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh); if (!hit) { c.set(p.look.skin); return; }
  const [name, [rx, ry, rw, rh]] = hit, u = (x - rx) / rw, v = (y - ry) / rh, k = p.kit;
  if (name === 'head') { c.set(p.look.style !== 'shaved' && hairMask(p.look, azimuthOf(u), 1 - v) > 0.45 ? p.look.hair : p.look.skin); return; }
  if (name === 'skin' || name === 'eye') { c.set(p.look.skin); return; }
  if (name === 'shirt' || name === 'sleeve') {
    const alt = k.pattern === 'stripes' ? Math.floor(u * (name === 'shirt' ? 20 : 6) + 0.5) % 2 === 1 : k.pattern === 'hoops' ? v > 0.2 && Math.floor((v - 0.2) / 0.13) % 2 === 0 : k.pattern === 'half' ? u > 0.5 : k.pattern === 'sash' ? name === 'shirt' && Math.abs(((u * 2) % 1) - (0.72 + v * 0.3)) < 0.09 : false;
    c.set(alt ? k.accent : k.shirt); if (k.pattern === 'fadeDown') c.lerp(new Color(k.accent), Math.max(0, v - 0.3)); return;
  }
  c.set(name === 'shorts' ? k.shorts : name === 'socks' ? k.socks : name === 'boots' ? k.boots : k.gloves ?? p.look.skin);
}
/** A plain solid that goes with the baked people. */
function prop(g: BufferGeometry, color: string, x: number, y: number, z: number): BufferGeometry {
  g.translate(x, y, z); const n = g.getAttribute('position').count, c = new Color(color), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.deleteAttribute('uv'); g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('cheer', g.getAttribute('position').clone()); g.setAttribute('info', new BufferAttribute(new Float32Array(n * 2), 2)); return g;
}

const kit = (shirt: string, shorts: string, socks = shorts, boots = '#0b0c0f'): Kit => ({ shirt, accent: shirt, pattern: 'plain', shorts, socks, boots });
const BLACK = kit('#343946', '#1d2029', '#262a34'), VEST = kit('#d9ff2a', '#141821'), GREY = kit('#3b4350', '#20242c');

/** Referee, assistant and corner flags near the play. */
function officials(): BufferGeometry {
  const parts = [
    bake({ look: lookOf(41), kit: BLACK, pose: POSES.official(), x: -7.6, z: 14.2, yaw: 2.35, detail: 'low' }, 1),
    bake({ look: lookOf(52), kit: BLACK, pose: POSES.rest(), x: 9.6, z: -0.35, yaw: -1.45, detail: 'low' }, 2),
    prop(new BoxGeometry(0.02, 0.62, 0.02), '#e8e4da', 9.42, 0.62, -0.12), prop(new BoxGeometry(0.02, 0.3, 0.36), '#f2c21a', 9.42, 0.44, 0.06),
  ];
  for (const x of [-34, 34]) { parts.push(prop(new CylinderGeometry(0.018, 0.022, 1.5, 6), '#f1f1ea', x, 0.75, 0)); parts.push(prop(new BoxGeometry(0.42, 0.3, 0.012), '#e04a2f', x + (x > 0 ? -0.22 : 0.22), 1.33, 0)); }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
/** Photographers, stewards and a camera crew behind the boards. */
function touchline(): BufferGeometry {
  const parts: BufferGeometry[] = []; let i = 100;
  const shoot = (x: number, z: number, yaw: number) => { const s = Math.sin(yaw), c = Math.cos(yaw); parts.push(bake({ look: lookOf(i), kit: i % 3 ? GREY : VEST, pose: POSES.photo(), x, y: 0.12, z, yaw, detail: 'far' }, i++)); const body = new BoxGeometry(0.16, 0.12, 0.1), lens = new CylinderGeometry(0.045, 0.06, 0.34, 8); lens.rotateX(Math.PI / 2); lens.translate(0, 0, 0.2); for (const [g, col] of [[body, '#15161a'], [lens, i % 2 ? '#d9d6cc' : '#1c1d22']] as const) { g.rotateY(yaw); parts.push(prop(g, col, x + s * 0.44, 1.3, z + c * 0.44)); } };
  for (const x of [-15.2, -13.9, -11.8, -9.1, -7.7, -6.2, 5.9, 7.0, 8.9, 10.4, 12.8, 14.1, 16]) shoot(x + (hash(x) - 0.5) * 0.5, -6.75, -x * 0.02);
  for (let x = -33; x <= 33; x += 6.6) if (Math.abs(x) > 7) parts.push(bake({ look: lookOf(i), kit: VEST, pose: i % 2 ? POSES.official() : POSES.rest(), x: x + 1.2, z: -8.1, yaw: Math.PI + 0.2 * (hash(i) - 0.5), detail: 'far' }, i++));
  for (const q of [-1, 1]) for (let z = 4; z < 104; z += 12.5) parts.push(bake({ look: lookOf(i), kit: i % 4 ? VEST : BLACK, pose: i % 2 ? POSES.official() : POSES.hips(), x: q * 38.6, z: z + hash(i) * 5, yaw: q * (Math.PI / 2) * (i % 3 ? 1 : -1), detail: 'far' }, i++));
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
function teams(a: Kit, b: Kit): BufferGeometry {
  const parts: BufferGeometry[] = [], linked = POSES.linked(), left = POSES.linkedL(), right = POSES.linkedR(), cheer = POSES.cheer();
  for (const team of [0, 1]) for (let i = 0; i < TEAM; i++) { const id = team * 20 + i, q = team ? 1 : -1; parts.push(bake({ look: lookOf(id), kit: team ? b : a, pose: i === 0 ? (team ? right : left) : i === TEAM - 1 ? (team ? left : right) : linked, cheer, x: q * (1.5 + i * SPACING), z: LINE + 0.1 * Math.sin(id * 2.3), yaw: Math.PI + (hash(id + 5) - 0.5) * 0.16, size: 0.96 + hash(id + 0.5) * 0.09, team, detail: 'far' }, id)); }
  return mergeGeometries(parts);
}

const VERT = 'varying vec2 vUv; uniform float depth; void main() { vUv = uv; gl_Position = vec4(position.xy, depth, 1.0); }';

/**
 * Everybody who is there but does not play. The rows on the halfway line lie between the pitch and the backdrop: they are drawn into a small
 * picture of their own, thrown out of focus, and put back at their distance, so that the taker in front stays the only sharp thing.
 */
export class Extras {
  private readonly rows = new Scene(); private readonly line: Mesh<BufferGeometry, MeshLambertMaterial>; private readonly near: Mesh; private readonly aside: Mesh;
  private readonly hemi = new HemisphereLight(); private readonly key = new DirectionalLight();
  private readonly sharp: WebGLRenderTarget | null; private readonly blur: ShaderMaterial; private readonly quad: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  private readonly mood = { uTime: { value: 0 }, uCheer: { value: new Vector2() } }; private readonly want = new Vector2(); private wear = '';
  private readonly fwd = new Vector3(); private readonly at = new Vector3();

  constructor(private readonly scene: Scene, far: Scene, private readonly scale: number, taps: number, blurred: boolean) {
    const people = () => {
      const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.mood); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cheer; attribute vec2 info; uniform float uTime; uniform vec2 uCheer;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float glad = clamp((info.x < 0.5 ? uCheer.x : uCheer.y) * 1.5 - info.y * 0.5, 0.0, 1.0), beat = uTime * (7.0 + info.y * 2.0) + info.y * 40.0;
        transformed = mix(transformed, cheer, glad); transformed.y += abs(sin(beat)) * 0.3 * glad;
        transformed.x += sin(uTime * 0.7 + info.y * 6.0) * 0.012 * position.y; transformed.z += sin(uTime * 0.9 + info.y * 17.0) * 0.010 * position.y;`); };
      m.customProgramCacheKey = () => 'extras'; return m;
    };
    this.line = new Mesh(new BufferGeometry(), people()); this.near = new Mesh(officials(), people()); this.aside = new Mesh(touchline(), people());
    for (const m of [this.line, this.near, this.aside]) m.frustumCulled = false;
    scene.add(this.near); far.add(this.aside); this.key.position.set(6, 14, -9); this.rows.add(this.hemi, this.key);
    for (const [x, z] of [[-7.6, 14.2], [9.6, -0.35]] as const) { const g = new PlaneGeometry(1, 0.8); g.rotateX(-Math.PI / 2); const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * smoothstep(0.5, 0.05, length(vUv - 0.5))); }' })); m.position.set(x, 0.028, z); m.renderOrder = 1; scene.add(m); }
    this.blur = new ShaderMaterial({
      depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { map: { value: null }, radius: { value: new Vector2() }, depth: { value: 0 } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 radius;
        void main() { vec4 sum = vec4(0.0); float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // every pixel looks in other directions: grain instead of a pattern
          for (int i = 0; i < ${taps}; i++) { float r = sqrt((float(i) + 0.5) / ${taps.toFixed(1)}), a = float(i) * 2.39996 + turn; sum += texture2D(map, vUv + vec2(cos(a), sin(a)) * r * radius); }
          gl_FragColor = sum / ${taps.toFixed(1)}; if (gl_FragColor.a < 0.003) discard; }`,
    });
    this.sharp = blurred ? new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter }) : null;
    if (this.sharp) { this.rows.add(this.line); this.blur.uniforms.map!.value = this.sharp.texture; this.quad = new Mesh(new PlaneGeometry(2, 2), this.blur); this.quad.frustumCulled = false; this.quad.renderOrder = -1; scene.add(this.quad); } else scene.add(this.line);
  }

  setAmbience(n: AmbienceName): void { const a = AMBIENCES[n]; this.hemi.color.set(a.hemi[0]); this.hemi.groundColor.set(a.hemi[1]); this.hemi.intensity = a.hemi[2] * 1.15; this.key.color.set(a.key.color); this.key.intensity = a.key.power * 0.75; }
  /** Colours of the taker's team mates and of the keeper's. */
  dress(taker: Kit, keeper: Kit): void { const k = JSON.stringify([taker, keeper]); if (k === this.wear) return; this.wear = k; this.line.geometry.dispose(); this.line.geometry = teams(taker, keeper); }
  /** Who is jumping: the taker's team, the keeper's, or nobody. */
  cheer(who: 'taker' | 'keeper' | null): void { this.want.set(who === 'taker' ? 1 : 0, who === 'keeper' ? 1 : 0); if (who === null) this.mood.uCheer.value.set(0, 0); }
  resize(w: number, h: number): void { const s = Math.min(this.scale * 1.15, 1000 / Math.max(w, h)); this.sharp?.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))); this.blur.uniforms.radius!.value.set(h / w, 1); }
  update(dt: number): void { this.mood.uTime.value = (this.mood.uTime.value + dt) % 600; this.mood.uCheer.value.lerp(this.want, 1 - Math.exp(-dt * 5)); }

  /** Draws the rows ahead of the main picture. `focus`: distance that is sharp. */
  render(r: WebGLRenderer, cam: PerspectiveCamera, focus: number): void {
    if (!this.sharp || !this.quad) return;
    cam.getWorldDirection(this.fwd); this.quad.visible = this.fwd.z > 0.05; if (!this.quad.visible) return;
    const d = -this.at.set(0, 1, LINE).applyMatrix4(cam.matrixWorldInverse).z, e = cam.projectionMatrix.elements, near = Math.max(1, d - 5), k = blurRadius(Math.max(1, d), focus, cam.fov) * 0.62, u = this.blur.uniforms;
    u.depth!.value = (-e[10]! * near + e[14]!) / near; (u.radius!.value as Vector2).set((k * this.sharp.height) / this.sharp.width, k);
    const was = r.getRenderTarget(), alpha = r.getClearAlpha(); r.setRenderTarget(this.sharp); r.setClearAlpha(0); r.render(this.rows, cam); r.setClearAlpha(alpha); r.setRenderTarget(was);
  }
  get target(): WebGLRenderTarget | null { return this.sharp; }
  get people(): Scene { return this.sharp ? this.rows : this.scene; }
  dispose(): void { for (const m of [this.line, this.near, this.aside]) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } this.sharp?.dispose(); this.blur.dispose(); }
}
