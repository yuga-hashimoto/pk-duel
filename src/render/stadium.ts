import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Sprite, SpriteMaterial, AdditiveBlending, type Scene, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from './atlas';
import type { QualitySpec } from './quality';

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): CanvasTexture => {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
};

function pitch(): Mesh[] {
  const tex = canvas(512, 512, (c) => {
    c.fillStyle = '#8f8f8f'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26000; i++) {
      const g = 105 + hash(i) * 95; c.strokeStyle = `rgba(${g - 6},${g + 6},${g - 16},.5)`; c.lineWidth = 0.8 + hash(i + 3) * 0.8;
      const x = hash(i + 0.5) * 512, y = hash(i + 0.7) * 512; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (hash(i + 5) - 0.5) * 5, y - 4 - hash(i + 9) * 7); c.stroke();
    }
  }, true);
  // Mowing stripes as vertex colours: crisp at any distance, no giant texture.
  const pos: number[] = [], uv: number[] = [], col: number[] = [], nor: number[] = [], a = new Color('#5fae4b'), b = new Color('#4d983e');
  const stripe = 5.5;
  for (let i = -3; i < 24; i++) {
    const z0 = i * stripe, z1 = z0 + stripe, c = i % 2 ? a : b, X = 48;
    for (const [x, z] of [[-X, z0], [-X, z1], [X, z0], [X, z0], [-X, z1], [X, z1]] as const) { pos.push(x, 0, z); uv.push(x / 1.6, z / 1.6); col.push(c.r, c.g, c.b); nor.push(0, 1, 0); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  const grass = new Mesh(g, new MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95 })); grass.receiveShadow = true;

  const W = 0.12, parts: BufferGeometry[] = [];
  const rect = (x0: number, z0: number, x1: number, z1: number) => { const p = new PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)); p.rotateX(-Math.PI / 2); p.translate((x0 + x1) / 2, 0.006, (z0 + z1) / 2); parts.push(p); };
  const ring = (cx: number, cz: number, r: number, from: number, to: number) => {
    const n = 48, P: number[] = [], U: number[] = [], N: number[] = [], I: number[] = [];
    for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n; for (const k of [r - W / 2, r + W / 2]) { P.push(cx + Math.sin(t) * k, 0.006, cz + Math.cos(t) * k); U.push(0, 0); N.push(0, 1, 0); } if (i < n) { const o = i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const q = new BufferGeometry(); q.setAttribute('position', new Float32BufferAttribute(P, 3)); q.setAttribute('normal', new Float32BufferAttribute(N, 3)); q.setAttribute('uv', new Float32BufferAttribute(U, 2)); q.setIndex(I); parts.push(q);
  };
  const L = 105, H = 34;
  rect(-H, -W, H, 0); rect(-H, L, H, L + W); rect(-H, 0, -H + W, L); rect(H - W, 0, H, L); rect(-H, L / 2, H, L / 2 + W); ring(0, L / 2, 9.15, 0, Math.PI * 2);
  for (const s of [1, -1]) {
    const z = (v: number) => (s === 1 ? v : L - v);
    for (const [hw, d] of [[20.16, 16.5], [9.16, 5.5]] as const) { rect(-hw, z(0), -hw + W, z(d)); rect(hw - W, z(0), hw, z(d)); rect(-hw, z(d - W), hw, z(d)); }
    const half = Math.acos(5.5 / 9.15); ring(0, z(11), 9.15, (s === 1 ? 0 : Math.PI) - half, (s === 1 ? 0 : Math.PI) + half);
    ring(0, z(11), 0.055, 0, Math.PI * 2);
  }
  const lines = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ color: '#eef4ea', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: DoubleSide }));
  lines.receiveShadow = true;
  return [grass, lines];
}

const BRANDS = ['ORBEX', 'NAMI WATER', 'VOLTIDE', 'KURO COFFEE', 'SKYLARK AIR', 'TANTO TOOLS', 'MIRA MOBILE', 'HALO GREEN'];
function boards(): Group {
  const g = new Group();
  const strip = (dim: boolean) => canvas(2048, 128, (c) => {
    c.fillStyle = dim ? '#0a1222' : '#0c1a36'; c.fillRect(0, 0, 2048, 128); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { c.font = 'italic 800 74px "Avenir Next Condensed","Arial Narrow",sans-serif'; c.fillStyle = dim ? '#33476b' : ['#dfe9ff', '#c8ff2e', '#ffd35a', '#7fe0ff'][i]!; c.fillText(BRANDS[(i + (dim ? 4 : 0)) % 8]!, 256 + i * 512, 68); }
  }, true);
  const add = (w: number, x: number, z: number, ry: number, dim: boolean) => {
    const t = strip(dim); t.repeat.x = w / 14.4;
    const m = new Mesh(new PlaneGeometry(w, 0.9), new MeshBasicMaterial({ map: t, color: dim ? '#ffffff' : '#a8a8a8' })); m.position.set(x, 0.47, z); m.rotation.y = ry; g.add(m);
  };
  add(24, 0, -6, 0, true); add(24, -24, -6, 0, false); add(24, 24, -6, 0, false);
  add(112, -37.5, 50, Math.PI / 2, false); add(112, 37.5, 50, -Math.PI / 2, false); add(75, 0, 110, Math.PI, false);
  return g;
}

/** 16 painted spectators: 8 sitting or standing calmly (top row), the same 8 with raised arms (bottom row). */
const people = () => canvas(1024, 512, (c) => {
  for (let i = 0; i < 16; i++) {
    const up = i > 7, k = i % 8; c.save(); c.translate(k * 128 + 64, (up ? 256 : 0) + 256);
    const skin = ['#e3b08a', '#c98e64', '#8a5a3c', '#f0c6a2', '#5e3a26', '#d9a27a', '#a86f4a', '#efc09a'][k]!, hair = ['#1b1410', '#3a2415', '#0d0a09', '#8a5a2b', '#120e0c', '#5a5a5a', '#1d1512', '#b98a4a'][k]!;
    c.lineCap = 'round'; c.strokeStyle = '#e8e8e8'; c.fillStyle = '#e8e8e8'; // clothes are tinted per person
    c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(-42, -86, -30, -112); c.quadraticCurveTo(0, -128, 30, -112); c.quadraticCurveTo(42, -86, 34, 0); c.fill();
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-3, -108, 6, 108);
    c.lineWidth = 17;
    const arm = (s: number) => { c.strokeStyle = '#d6d6d6'; c.beginPath(); c.moveTo(s * 30, -100); if (up) c.lineTo(s * (40 + (k % 3) * 4), -140); else c.lineTo(s * 40, -52); c.stroke(); c.strokeStyle = skin; c.lineWidth = 12; c.beginPath(); if (up) { c.moveTo(s * (41 + (k % 3) * 4), -142); c.lineTo(s * (34 - (k % 2) * 12), -196); } else { c.moveTo(s * 40, -50); c.lineTo(s * 14, -36); } c.stroke(); c.lineWidth = 17; };
    arm(-1); arm(1);
    c.fillStyle = skin; c.fillRect(-9, -132, 18, 20); c.beginPath(); c.ellipse(0, -148, 18, 23, 0, 0, 7); c.fill();
    c.fillStyle = hair; c.beginPath(); c.ellipse(0, -156, 20, 19, 0, Math.PI, 0); c.fill(); if (k % 3 === 1) { c.fillRect(-20, -158, 7, 34); c.fillRect(13, -158, 7, 34); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(-8, -147, 4, 3); c.fillRect(4, -147, 4, 3); if (up) { c.beginPath(); c.ellipse(0, -136, 5, 6, 0, 0, 7); c.fill(); }
    if (k === 2 || k === 6) { c.fillStyle = '#ffffff'; c.fillRect(-26, -122, 52, 11); }
    c.restore();
  }
});

interface Stand { x: number; z: number; ry: number; w: number; rows: number; y: number; back: number }
const STANDS: readonly Stand[] = [
  { x: 0, z: -9.5, ry: 0, w: 74, rows: 22, y: 1.2, back: 0 }, { x: 0, z: -29, ry: 0, w: 86, rows: 16, y: 14.5, back: 1 },
  { x: -41, z: 50, ry: Math.PI / 2, w: 112, rows: 18, y: 1.2, back: 0 }, { x: 41, z: 50, ry: -Math.PI / 2, w: 112, rows: 18, y: 1.2, back: 0 },
  { x: 0, z: 113.5, ry: Math.PI, w: 74, rows: 20, y: 1.2, back: 0 }, { x: 0, z: 131, ry: Math.PI, w: 86, rows: 14, y: 13.5, back: 1 },
];
const RUN = 0.82, RISE = 0.5;

export interface Stadium { group: Group; excite(v: number): void; update(dt: number): void; sun: DirectionalLight }

export function buildStadium(scene: Scene, q: QualitySpec): Stadium {
  const group = new Group(); scene.add(group);
  scene.background = new Color('#070c1a'); scene.fog = new Fog('#0d1528', 60, 210);
  group.add(...pitch(), boards());

  const concrete = new MeshStandardMaterial({ color: '#1a2438', roughness: 1 }), steps: BufferGeometry[] = [], decks: BufferGeometry[] = [];
  const M = new Matrix4(), R = new Matrix4();
  for (const s of STANDS) {
    // A sloped deck with a painted row pattern would shimmer; plain dark slabs read as rows of people.
    const deck = new BoxGeometry(s.w, 0.4, Math.hypot(s.rows * RUN, s.rows * RISE)); deck.rotateX(Math.atan2(RISE, RUN)); deck.translate(0, s.y + (s.rows * RISE) / 2 - 0.35, (-s.rows * RUN) / 2);
    const wall = new BoxGeometry(s.w, s.back ? 2.2 : 1.3, 0.3); wall.translate(0, s.y - (s.back ? 0.9 : 0.55), 0.3);
    const uv = deck.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (s.w / 12), uv.getY(i) * ((s.rows * RUN) / 8));
    for (const g of [deck, wall]) { g.applyMatrix4(R.makeRotationY(s.ry)).applyMatrix4(M.makeTranslation(s.x, 0, s.z)); (g === deck ? decks : steps).push(g); }
  }
  // Dim painted people behind the instanced ones: sections without instances still look full.
  const packed = canvas(512, 256, (c) => { c.fillStyle = '#141c2e'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 900; i++) { const x = hash(i) * 512, y = Math.floor(hash(i + 0.5) * 10) * 25.6 + 14; c.fillStyle = `hsl(${hash(i + 7) * 360} ${20 + hash(i + 2) * 35}% ${16 + hash(i + 3) * 20}%)`; c.fillRect(x, y, 13, 13); c.fillStyle = `hsl(24 38% ${22 + hash(i + 4) * 26}%)`; c.fillRect(x + 4, y - 7, 5.5, 7); } }, true);
  group.add(new Mesh(mergeGeometries(decks), new MeshBasicMaterial({ map: packed })));
  for (const [w, x, z, ry] of [[96, 0, -44, 0], [96, 0, 146, 0], [190, -58, 50, Math.PI / 2], [190, 58, 50, Math.PI / 2]] as const) {
    const roof = new BoxGeometry(w, 0.8, 26); roof.rotateX(ry ? 0 : z < 0 ? 0.08 : -0.08); roof.applyMatrix4(R.makeRotationY(ry)); roof.translate(x * 0.98, ry ? 17 : 30, z + (ry ? 0 : z < 0 ? 12 : -12)); steps.push(roof);
  }
  group.add(new Mesh(mergeGeometries(steps), concrete));

  const c = crowd(q); group.add(c.mesh);
  group.add(...floodlights());

  const hemi = new HemisphereLight('#dbe7ff', '#4d7a3c', 1.55);
  const sun = new DirectionalLight('#fff4e0', 2.7); sun.position.set(6, 17, 22); sun.target.position.set(0, 0, 5);
  const fill = new DirectionalLight('#dfe9ff', 1.5); fill.position.set(-9, 13, -9); fill.target.position.set(0, 0, 8);
  if (q.shadow) {
    sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.normalBias = 0.025; sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 9, bottom: -9, near: 2, far: 45 });
  }
  group.add(hemi, sun, sun.target, fill, fill.target);
  return { group, sun, excite: c.excite, update: c.update };
}

function crowd(q: QualitySpec): { mesh: InstancedMesh; excite(v: number): void; update(dt: number): void } {
  const seats: { x: number; y: number; z: number; ry: number; key: number }[] = [];
  STANDS.forEach((s, n) => {
    const cos = Math.cos(s.ry), sin = Math.sin(s.ry), cols = Math.floor(s.w / 0.56);
    for (let r = 0; r < s.rows; r++) for (let i = 0; i < cols; i++) {
      const id = n * 100000 + r * 1000 + i; if (hash(id) < 0.05 || i % 34 === 0) continue;
      const lx = (i + 0.5) * 0.56 - s.w / 2 + (hash(id + 0.3) - 0.5) * 0.12, lz = -r * RUN - 0.4;
      // Fill what the shooter looks at first; far corners last.
      const view = n === 0 ? r * 1.2 + Math.abs(lx) * 0.55 : n === 1 ? 18 + r + Math.abs(lx) * 0.5 : n === 4 ? 12 + r + Math.abs(lx) * 0.5 : 30 + r + Math.abs(lx) * 0.4;
      seats.push({ x: s.x + lx * cos + lz * sin, y: s.y + r * RISE - 0.1, z: s.z - lx * sin + lz * cos, ry: s.ry, key: view + hash(id + 0.9) * 14 });
    }
  });
  seats.sort((a, b) => a.key - b.key);
  const n = Math.min(q.crowd, seats.length), geo = new PlaneGeometry(0.72, 1.36); geo.translate(0, 0.68, 0);
  const mat = new MeshBasicMaterial({ map: people() as Texture, alphaTest: 0.5, side: DoubleSide });
  const uniforms = { uTime: { value: 0 }, uExcite: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; uniform float uTime; uniform float uExcite;')
      .replace('#include <uv_vertex>', `
        float cell = floor(seed * 8.0); float up = step(fract(seed * 91.7), uExcite * 1.15 - 0.12);
        vMapUv = vec2((uv.x + cell) / 8.0, uv.y * 0.5 + (1.0 - up) * 0.5);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = seed * 61.0;
        transformed.x += sin(uTime * (1.0 + fract(seed * 7.0)) + ph) * 0.025 * uv.y;
        transformed.y += abs(sin(uTime * (6.0 + fract(seed * 13.0) * 2.5) + ph)) * 0.24 * uExcite * up;`);
    // Clothes are painted grey: tint only colourless texels, so faces keep their skin tone.
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
        float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float cloth = 1.0 - smoothstep(0.02, 0.12, hi - lo);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.5, diffuseColor.rgb * vColor.rgb, cloth);`);
  };
  const mesh = new InstancedMesh(geo, mat, n), m = new Matrix4(), t = new Matrix4(), seed = new Float32Array(n), col = new Color();
  const cloth = ['#c23b3b', '#2f58c9', '#e9e6dc', '#1f2430', '#d9b23a', '#3b8f5a', '#5b6474', '#a7b2c4', '#7a2f4f', '#22314f'];
  for (let i = 0; i < n; i++) {
    const s = seats[i]!; m.makeRotationY(s.ry).premultiply(t.makeTranslation(s.x, s.y, s.z)); mesh.setMatrixAt(i, m);
    seed[i] = hash(i * 1.37); col.set(cloth[Math.floor(hash(i + 0.21) * cloth.length)]!).lerp(new Color('#8a93a6'), 0.25).multiplyScalar(0.42 + hash(i + 0.4) * 0.2); mesh.setColorAt(i, col);
  }
  geo.setAttribute('seed', new InstancedBufferAttribute(seed, 1));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  let goal = 0.08;
  return { mesh, excite: (v) => { goal = v; }, update: (dt) => { uniforms.uTime.value += dt; uniforms.uExcite.value += (goal - uniforms.uExcite.value) * Math.min(1, dt * 3.5); } };
}

function floodlights(): (Mesh | Sprite)[] {
  const glow = canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(235,244,255,.55)'); g.addColorStop(0.5, 'rgba(180,205,255,.12)'); g.addColorStop(1, 'rgba(160,190,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const lamps: BufferGeometry[] = [], out: (Mesh | Sprite)[] = [], mat = new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true });
  for (const [x, y, z, ry] of [[-26, 27, -22, 0.4], [26, 27, -22, -0.4], [-47, 17, 22, 1.4], [47, 17, 22, -1.4], [-47, 17, 74, 1.7], [47, 17, 74, -1.7], [-26, 27, 124, 2.8], [26, 27, 124, -2.8]] as const) {
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 2; j++) { const g = new BoxGeometry(0.7, 0.5, 0.2); g.translate(i * 0.95, j * 0.75, 0); g.rotateY(ry); g.translate(x, y, z); lamps.push(g); }
    const s = new Sprite(mat); s.position.set(x, y + 0.4, z); s.scale.setScalar(17); out.push(s);
  }
  out.unshift(new Mesh(mergeGeometries(lamps), new MeshBasicMaterial({ color: '#ffffff', fog: false })));
  return out;
}
