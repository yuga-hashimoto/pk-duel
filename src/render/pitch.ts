import {
  BufferAttribute, BufferGeometry, DataTexture, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, NoColorSpace,
  PlaneGeometry, RepeatWrapping, RGBAFormat, type Material, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three';
import { hash } from './noise';

/** Edges of the playing area that is drawn sharp; everything behind the boards belongs to the backdrop. */
const AREA = { x: 37.5, z0: -6, z1: 110 };
export const GRASS_H = 0.024;
const TILE = 0.62;

/** Shared GLSL: mowing stripes, white lines, wear and colour of the grass at a point (metres). */
const GROUND = `
  uniform float uWet; uniform vec3 uGrass;
  float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float gBand(float d, float w) { float e = max(fwidth(d), 0.002); return 1.0 - smoothstep(w - e * 0.6, w + e * 0.6, abs(d)); }
  float gBox(vec2 p, float hw, float depth) { // three sides of a box that stands on the goal line
    float side = gBand(abs(p.x) - hw + 0.06, 0.06) * step(0.0, p.y) * step(p.y, depth);
    return max(side, gBand(p.y - depth + 0.06, 0.06) * step(abs(p.x), hw)); }
  float gLines(vec2 p) {
    vec2 q = vec2(p.x, p.y > 52.5 ? 105.0 - p.y : p.y);
    float inside = step(abs(p.x), 34.0) * step(-0.12, p.y) * step(p.y, 105.12);
    float m = gBand(q.y + 0.06, 0.06);
    m = max(m, gBand(abs(p.x) - 33.94, 0.06)); m = max(m, gBand(p.y - 52.5, 0.06));
    m = max(m, max(gBox(q, 20.16, 16.5), gBox(q, 9.16, 5.5)));
    float d = length(q - vec2(0.0, 11.0));
    m = max(m, gBand(d - 9.09, 0.06) * step(16.5, q.y)); m = max(m, 1.0 - smoothstep(0.1, 0.118, d));
    m = max(m, gBand(length(p - vec2(0.0, 52.5)) - 9.09, 0.06));
    m = max(m, gBand(length(vec2(abs(p.x) - 34.0, p.y)) - 0.94, 0.06)); // corner arcs
    return m * inside; }
  float gWear(vec2 p) { // trodden: around the spot, where takers plant their foot, and the goal mouth
    float n = gNoise(p * 7.0) * 0.6 + gNoise(p * 19.0) * 0.4;
    float spot = exp(-dot((p - vec2(-0.05, 11.15)) * vec2(1.5, 1.1), (p - vec2(-0.05, 11.15)) * vec2(1.5, 1.1)) * 3.2);
    float mouth = exp(-pow(p.x / 1.5, 2.0) - pow((p.y - 0.45) / 0.5, 2.0));
    return clamp((spot * 0.75 + mouth * 0.7) * smoothstep(0.32, 0.72, n + 0.12), 0.0, 1.0); }
  vec3 gColor(vec2 p, float tint) {
    // The mower lays the blades away from it, then back again: seen from the other side, light and dark bands change places.
    vec2 q = p + (vec2(gNoise(p * 2.3), gNoise(p * 2.3 + 17.0)) - 0.5) * 0.16; vec3 eye = cameraPosition - vec3(p.x, 0.0, p.y);
    vec2 to = normalize(eye.xz + 1e-4); float low = 1.0 - eye.y / length(eye);
    float band = smoothstep(-0.09, 0.09, sin(q.y * 0.5711987)) * 2.0 - 1.0; // 5.5 m
    float cross_ = smoothstep(-0.09, 0.09, sin(q.x * 0.5711987)) * 2.0 - 1.0;
    vec3 c = uGrass * (0.97 + 0.155 * band * clamp(to.y * 1.6, -1.0, 1.0) * (0.45 + 0.55 * low) + 0.05 * cross_ * (0.5 + abs(to.x)));
    float big = gNoise(p * 0.35) * 0.5 + gNoise(p * 1.7) * 0.3 + gNoise(p * 0.07 + 3.0) * 0.2;
    c *= 0.84 + 0.32 * big; c = mix(c, c * vec3(1.22, 1.06, 0.62), smoothstep(0.5, 0.95, gNoise(p * 0.9 + 7.0)) * 0.42);
    c = mix(c, c * vec3(0.74, 0.9, 0.86), smoothstep(0.55, 0.9, gNoise(p * 0.21 + 31.0)) * 0.35);
    c *= 0.72 + 0.56 * tint; c *= 1.0 + 0.16 * low * low; // light comes through the blades when the sun is low in the eye
    c = mix(c, vec3(0.19, 0.125, 0.07) * (0.7 + 0.6 * tint), gWear(p) * 0.8);
    c = mix(c, vec3(0.78, 0.8, 0.76) * (0.72 + 0.4 * tint), gLines(p) * 0.9 * (1.0 - gWear(p) * 0.4));
    return c * (1.0 - 0.28 * uWet); }
`;

/** Blade heights (0..1) and tints: thousands of thin, slightly leaning tufts that tile seamlessly. */
function bladeTexture(): DataTexture {
  const N = 256, h = new Float32Array(N * N), tint = new Float32Array(N * N);
  for (let i = 0; i < 5200; i++) {
    const x = hash(i + 0.13) * N, y = hash(i + 0.77) * N, H = 0.45 + 0.55 * hash(i + 0.4), a = hash(i + 0.9) * 6.283, len = 2.5 + hash(i + 0.6) * 4.5, t = hash(i + 0.21);
    for (let s = 0; s <= 6; s++) {
      const u = s / 6, cx = x + Math.cos(a) * len * u, cy = y + Math.sin(a) * len * u, top = H * (0.35 + 0.65 * u);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const k = (((Math.round(cy) + dy + N) % N) * N) + ((Math.round(cx) + dx + N) % N), v = top * (dx || dy ? 0.72 : 1);
        if (v > h[k]!) { h[k] = v; tint[k] = t; }
      }
    }
  }
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = Math.round(Math.min(1, h[i]!) * 255); d[i * 4 + 1] = Math.round(tint[i]! * 255); d[i * 4 + 3] = 255; }
  const t = new DataTexture(d, N, N, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = NoColorSpace; t.needsUpdate = true;
  return t;
}

export interface Pitch { group: Group; update(dt: number): void; look(grass: string, wet: number, sky: Texture | null): void }

/** Grass with real height near the play: thin shells whose blades hide the soles, over a flat ground. */
export function buildPitch(shells: number): Pitch {
  const group = new Group(), blades = bladeTexture();
  const uniforms = { uWet: { value: 0 }, uGrass: { value: { r: 0.1, g: 0.3, b: 0.06 } }, uBlades: { value: blades }, uTime: { value: 0 } };
  const patch = (m: Material, shell: boolean) => {
    m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vGround; ${shell ? 'attribute float level; varying float vLevel;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${shell ? `vLevel = level; transformed.y += level * ${GRASS_H.toFixed(4)};` : ''}\nvGround = vec2(transformed.x, transformed.z);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGround; uniform sampler2D uBlades; uniform float uTime; ${shell ? 'varying float vLevel;' : ''}\n${GROUND}`)
        .replace('#include <map_fragment>', shell ? `
          vec2 sway = vec2(0.012, 0.007) * vLevel * vLevel * (1.0 + 0.5 * sin(uTime * 1.3 + vGround.x * 1.7));
          vec4 blade = texture2D(uBlades, (vGround + sway) / ${TILE});
          // Blades get shorter towards the edge of the detailed patch, so it melts into the flat ground.
          float rim = min((9.6 - abs(vGround.x)) * 0.4, min((vGround.y + 4.0) * 0.8, (17.0 - vGround.y) * 0.2)); rim = clamp(rim - 0.35 * gNoise(vGround * 3.1), 0.0, 1.0);
          if (blade.r * rim < vLevel * (1.0 + 0.9 * gWear(vGround))) discard;
          // Towards the edge and far away its shades run together into those of the flat ground.
          float close = rim * (1.0 - smoothstep(9.0, 24.0, distance(cameraPosition, vec3(vGround.x, 0.0, vGround.y))));
          vec4 wide = texture2D(uBlades, vGround / ${(TILE * 5.3).toFixed(3)} + 0.37);
          diffuseColor.rgb = gColor(vGround, mix(blade.g * 0.6 + wide.g * 0.4, blade.g, close)) * mix((0.44 + 0.4 * blade.r + 0.14 * wide.r), 0.3 + 0.76 * vLevel, close * 0.85);`
          : `vec4 blade = texture2D(uBlades, vGround / ${TILE}); vec4 wide = texture2D(uBlades, vGround / ${(TILE * 5.3).toFixed(3)} + 0.37);
          diffuseColor.rgb = gColor(vGround, blade.g * 0.6 + wide.g * 0.4) * (0.44 + 0.4 * blade.r + 0.14 * wide.r);`);
      if (!shell) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.96, 0.42, uWet * (0.55 + 0.45 * gNoise(vGround * 2.3)));')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.06 + 0.3 * uWet; material.specularF90 *= 0.02 + 0.12 * uWet; // dry grass has no sheen');
    };
    m.customProgramCacheKey = () => (shell ? 'grass-shell' : 'grass-ground');
  };
  const w = AREA.x * 2, l = AREA.z1 - AREA.z0, plane = new PlaneGeometry(w, l); plane.rotateX(-Math.PI / 2); plane.translate(0, 0, (AREA.z0 + AREA.z1) / 2);
  const ground = new MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.05 }); patch(ground, false);
  const base = new Mesh(plane, ground); base.receiveShadow = true; group.add(base);
  if (shells > 0) {
    const g = new BufferGeometry(), x = 9.6, z0 = -4, z1 = 17;
    g.setAttribute('position', new BufferAttribute(new Float32Array([-x, 0, z1, x, 0, z1, x, 0, z0, -x, 0, z0]), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('level', new InstancedBufferAttribute(new Float32Array(Array.from({ length: shells }, (_, i) => (i + 1) / (shells + 0.6))), 1));
    const mat = new MeshLambertMaterial(); patch(mat, true);
    const mesh = new InstancedMesh(g, mat, shells), id = new Matrix4(); for (let i = 0; i < shells; i++) mesh.setMatrixAt(i, id);
    mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  }
  return {
    group, update: (dt) => { uniforms.uTime.value += dt; },
    look: (grass, wet, sky) => { const n = parseInt(grass.slice(1), 16), f = (v: number) => (v / 255) ** 2.2; uniforms.uGrass.value = { r: f((n >> 16) & 255), g: f((n >> 8) & 255), b: f(n & 255) }; uniforms.uWet.value = wet; ground.envMap = sky; ground.envMapIntensity = 0.02 + 0.08 * wet; },
  };
}
