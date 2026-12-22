import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LineSegments, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AMBIENCES, type Ambience, type AmbienceName } from './ambience';
import { hash } from './atlas';
import { buildPitch } from './pitch';
import type { QualitySpec } from './quality';

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): CanvasTexture => {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
};

const BRANDS = ['ORBEX', 'NAMI WATER', 'VOLTIDE', 'KURO COFFEE', 'SKYLARK AIR', 'TANTO TOOLS', 'MIRA MOBILE', 'HALO GREEN'];
function boards(): { group: Group; mats: MeshBasicMaterial[] } {
  const g = new Group(), mats: MeshBasicMaterial[] = [];
  const strip = (dim: boolean) => canvas(2048, 128, (c) => {
    c.fillStyle = dim ? '#0a1222' : '#0c1a36'; c.fillRect(0, 0, 2048, 128); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { c.font = 'italic 800 74px "Avenir Next Condensed","Arial Narrow",sans-serif'; c.fillStyle = dim ? '#3b527c' : ['#dfe9ff', '#c8ff2e', '#ffd35a', '#7fe0ff'][i]!; c.fillText(BRANDS[(i + (dim ? 4 : 0)) % 8]!, 256 + i * 512, 68); }
  }, true);
  const add = (w: number, x: number, z: number, ry: number, dim: boolean) => {
    const t = strip(dim); t.repeat.x = w / 14.4;
    const mat = new MeshBasicMaterial({ map: t }); mats.push(mat); const m = new Mesh(new PlaneGeometry(w, 0.9), mat); m.position.set(x, 0.47, z); m.rotation.y = ry; g.add(m);
  };
  add(24, 0, -6, 0, true); add(24, -24, -6, 0, false); add(24, 24, -6, 0, false);
  add(112, -37.5, 50, Math.PI / 2, false); add(112, 37.5, 50, -Math.PI / 2, false); add(75, 0, 110, Math.PI, false);
  return { group: g, mats };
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

export interface Stadium {
  /** everything behind the boards: drawn out of focus */
  far: Scene;
  excite(v: number): void; update(dt: number): void; setAmbience(name: AmbienceName): void;
}

/** Sky with a horizon glow; also the source of reflections. */
function dome(): { mesh: Mesh; set(top: Color, low: Color): void } {
  const mat = new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new Color() }, low: { value: new Color() } }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vDir; uniform vec3 top; uniform vec3 low; void main() { float h = clamp(normalize(vDir).y, 0.0, 1.0); gl_FragColor = vec4(mix(low, top, pow(smoothstep(0.0, 0.7, h), 0.6)), 1.0); }' });
  const mesh = new Mesh(new SphereGeometry(230, 24, 12), mat); mesh.position.z = 50; mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, set: (t, l) => { (mat.uniforms.top!.value as Color).copy(t); (mat.uniforms.low!.value as Color).copy(l); } };
}

/** What shiny things see: sky, lamps, a band of people and the pitch. */
function reflections(r: WebGLRenderer, a: Ambience): WebGLRenderTarget {
  const s = new Scene(), d = dome(); d.mesh.position.z = 0; d.set(new Color(a.sky[0]), new Color(a.sky[1])); d.mesh.scale.setScalar(0.1); s.add(d.mesh);
  const box = (w: number, h: number, x: number, y: number, z: number, c: Color) => { const m = new Mesh(new BoxGeometry(w, h, w), new MeshBasicMaterial({ color: c })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const lamp = new Color(a.key.color).multiplyScalar(6 + a.lamps * 1.6);
  for (const [x, z] of [[-9, -9], [9, -9], [-10, 9], [10, 9]] as const) box(2.6, 1.3, x, 8.5, z, lamp);
  const people = new Color(a.crowd).multiplyScalar(a.crowdPower * 0.22), grass = new Color(a.grass).multiplyScalar(0.55);
  for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; box(5.6, 5, Math.sin(t) * 13, 2.6, Math.cos(t) * 13, people); }
  const floor = new Mesh(new PlaneGeometry(40, 40), new MeshBasicMaterial({ color: grass })); floor.rotateX(-Math.PI / 2); floor.position.y = -1; s.add(floor);
  const gen = new PMREMGenerator(r), out = gen.fromScene(s, 0.02); gen.dispose();
  s.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return out;
}

const DROPS = 1400;
/** Falling streaks in the space between camera and goal. */
function rain(): { mesh: LineSegments; update(dt: number): void } {
  const pos = new Float32Array(DROPS * 6), end = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) { const x = (hash(i) - 0.5) * 22, y = hash(i + 0.3) * 9, z = hash(i + 0.6) * 27 - 6; for (const k of [0, 1]) { pos.set([x, y, z], i * 6 + k * 3); end[i * 2 + k] = k; } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('end', new BufferAttribute(end, 1));
  const mat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: 'attribute float end; uniform float t; varying float vA; void main() { vec3 p = position; p.y = mod(p.y - t * 9.5, 9.0) + end * 0.34; p.x += p.y * 0.07; vA = end; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.62, 0.7, 0.8) * 0.3 * (1.0 - vA), 1.0); }' });
  const mesh = new LineSegments(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, update: (dt) => { if (mesh.visible) mat.uniforms.t!.value = ((mat.uniforms.t!.value as number) + dt) % 900; } };
}

export function buildStadium(scene: Scene, q: QualitySpec, renderer: WebGLRenderer): Stadium {
  const far = new Scene(), sky = dome(), led = boards(), pitch = buildPitch(q.shells), wet = rain();
  far.fog = new Fog('#000000', 70, 240); far.add(sky.mesh, led.group);
  scene.fog = new Fog('#000000', 70, 240); scene.add(pitch.group, wet.mesh);
  const apron = new Mesh(new PlaneGeometry(200, 220), new MeshStandardMaterial({ color: '#20301c', roughness: 1 })); apron.rotateX(-Math.PI / 2); apron.position.set(0, -0.02, 50); far.add(apron);

  const concrete = new MeshStandardMaterial({ color: '#39435a', roughness: 1 }), steps: BufferGeometry[] = [], decks: BufferGeometry[] = [];
  const M = new Matrix4(), R = new Matrix4();
  for (const s of STANDS) {
    const deck = new BoxGeometry(s.w, 0.4, Math.hypot(s.rows * RUN, s.rows * RISE)); deck.rotateX(Math.atan2(RISE, RUN)); deck.translate(0, s.y + (s.rows * RISE) / 2 - 0.35, (-s.rows * RUN) / 2);
    const wall = new BoxGeometry(s.w, s.back ? 2.2 : 1.3, 0.3); wall.translate(0, s.y - (s.back ? 0.9 : 0.55), 0.3);
    const uv = deck.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (s.w / 12), uv.getY(i) * ((s.rows * RUN) / 8));
    for (const g of [deck, wall]) { g.applyMatrix4(R.makeRotationY(s.ry)).applyMatrix4(M.makeTranslation(s.x, 0, s.z)); (g === deck ? decks : steps).push(g); }
  }
  // Dim painted people behind the instanced ones: sections without instances still look full.
  const packed = canvas(512, 256, (c) => { c.fillStyle = '#1c2230'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 900; i++) { const x = hash(i) * 512, y = Math.floor(hash(i + 0.5) * 10) * 25.6 + 14; c.fillStyle = `hsl(${hash(i + 7) * 360} ${6 + hash(i + 2) * 18}% ${20 + hash(i + 3) * 26}%)`; c.fillRect(x, y, 13, 13); c.fillStyle = `hsl(24 30% ${26 + hash(i + 4) * 26}%)`; c.fillRect(x + 4, y - 7, 5.5, 7); } }, true);
  const deckMat = new MeshBasicMaterial({ map: packed }); far.add(new Mesh(mergeGeometries(decks), deckMat));
  for (const [w, x, z, ry] of [[96, 0, -44, 0], [96, 0, 146, 0], [190, -58, 50, Math.PI / 2], [190, 58, 50, Math.PI / 2]] as const) {
    const roof = new BoxGeometry(w, 0.8, 26); roof.rotateX(ry ? 0 : z < 0 ? 0.08 : -0.08); roof.applyMatrix4(R.makeRotationY(ry)); roof.translate(x * 0.98, ry ? 17 : 30, z + (ry ? 0 : z < 0 ? 12 : -12)); steps.push(roof);
  }
  // Closed bowl: back walls up to the roofs, so the sky shows above the stadium and not through it.
  for (const [w, h, x, z, ry] of [[130, 36, 0, -47, 0], [130, 36, 0, 149, 0], [200, 21, -59, 50, Math.PI / 2], [200, 21, 59, 50, Math.PI / 2], [46, 24, -48, -30, 0.8], [46, 24, 48, -30, -0.8], [46, 24, -48, 132, -0.8], [46, 24, 48, 132, 0.8]] as const) { const wall = new BoxGeometry(w, h, 0.6); wall.applyMatrix4(R.makeRotationY(ry)); wall.translate(x, h / 2 - 1, z); steps.push(wall); }
  far.add(new Mesh(mergeGeometries(steps), concrete));

  const c = crowd(q); far.add(c.mesh);
  const lamps = floodlights(); far.add(...lamps.parts);

  const hemi = new HemisphereLight(), key = new DirectionalLight(), fill = new DirectionalLight(), farHemi = new HemisphereLight();
  key.target.position.set(0, 0, 5); fill.target.position.set(0, 0, 6);
  const shade = (l: DirectionalLight, size: number, strength: number) => {
    l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.normalBias = 0.02; l.shadow.bias = -0.0004; l.shadow.radius = 3; l.shadow.intensity = strength;
    Object.assign(l.shadow.camera, { left: -7, right: 7, top: 10, bottom: -10, near: 2, far: 48 });
  };
  if (q.shadow) shade(key, q.shadow, 1);
  if (q.shadow === 2048) shade(fill, 1024, 0.9); // a floodlit player throws more than one shadow
  scene.add(hemi, key, key.target, fill, fill.target); far.add(farHemi);

  let env: WebGLRenderTarget | null = null, name: AmbienceName | null = null;
  const setAmbience = (n: AmbienceName) => {
    if (n === name) return;
    name = n; const a = AMBIENCES[n], people = new Color(a.crowd).multiplyScalar(a.crowdPower), haze = new Color(a.haze);
    sky.set(new Color(a.sky[0]), new Color(a.sky[1])); (far.fog as Fog).color.copy(haze); (scene.fog as Fog).color.copy(haze);
    for (const h of [hemi, farHemi]) { h.color.set(a.hemi[0]); h.groundColor.set(a.hemi[1]); h.intensity = a.hemi[2]; }
    farHemi.intensity = a.hemi[2] * (0.35 + a.crowdPower);
    for (const [l, v] of [[key, a.key], [fill, a.fill]] as const) { l.color.set(v.color); l.intensity = v.power; l.position.set(...v.at); }
    c.light(people); deckMat.color.copy(people); for (const m of led.mats) m.color.setScalar(a.boards); lamps.power(a.lamps);
 wet.mesh.visible = n === 'rain'; renderer.toneMappingExposure = a.exposure;
    if (q.reflections) { env?.dispose(); env = reflections(renderer, a); scene.environment = env.texture; scene.environmentIntensity = a.reflect; }
    pitch.look(a.grass, a.wet, env?.texture ?? null);
  };
  setAmbience('night');
  return { far, setAmbience, excite: c.excite, update: (dt) => { c.update(dt); pitch.update(dt); wet.update(dt); } };
}

function crowd(q: QualitySpec): { mesh: InstancedMesh; excite(v: number): void; update(dt: number): void; light(c: Color): void } {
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
  const uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uLight: { value: new Color(1, 1, 1) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; uniform float uTime; uniform float uExcite; varying float vFlash;')
      .replace('#include <uv_vertex>', `
        float cell = floor(seed * 8.0); float up = step(fract(seed * 91.7), uExcite * 1.15 - 0.12);
        vMapUv = vec2((uv.x + cell) / 8.0, uv.y * 0.5 + (1.0 - up) * 0.5);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = seed * 61.0;
        vFlash = step(0.9993, fract(sin(floor(uTime * 7.0) * 12.99 + seed * 913.7) * 43758.5)) * step(0.55, uv.y); // phones and cameras
        transformed.x += sin(uTime * (1.0 + fract(seed * 7.0)) + ph) * 0.025 * uv.y;
        transformed.y += abs(sin(uTime * (6.0 + fract(seed * 13.0) * 2.5) + ph)) * 0.24 * uExcite * up;`);
    // Clothes are painted grey: tint only colourless texels, so faces keep their skin tone.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLight; varying float vFlash;').replace('#include <color_fragment>', `
        float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float cloth = 1.0 - smoothstep(0.02, 0.12, hi - lo);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, diffuseColor.rgb * vColor.rgb, cloth) * uLight + vFlash * vec3(7.0, 7.6, 9.0);`);
  };
  const mesh = new InstancedMesh(geo, mat, n), m = new Matrix4(), t = new Matrix4(), seed = new Float32Array(n), col = new Color();
  // Mostly dark jackets and club colours, a few bright ones: what a real end looks like.
  const cloth = ['#1d2230', '#20283c', '#2d3340', '#3a3f4a', '#14161c', '#e4e2da', '#c9ced8', '#1c3f9c', '#1c3f9c', '#2a57c4', '#8c2430', '#b7352f', '#59616e', '#7d6a4e', '#27483a', '#d8b04a'];
  for (let i = 0; i < n; i++) {
    const s = seats[i]!; m.makeRotationY(s.ry).premultiply(t.makeTranslation(s.x, s.y, s.z)); mesh.setMatrixAt(i, m);
    seed[i] = hash(i * 1.37); col.set(cloth[Math.floor(hash(i + 0.21) * cloth.length)]!).multiplyScalar(0.7 + hash(i + 0.4) * 0.6); mesh.setColorAt(i, col);
  }
  geo.setAttribute('seed', new InstancedBufferAttribute(seed, 1));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  let goal = 0.08;
  return { mesh, light: (l) => { uniforms.uLight.value.copy(l); }, excite: (v) => { goal = v; }, update: (dt) => { uniforms.uTime.value += dt; uniforms.uExcite.value += (goal - uniforms.uExcite.value) * Math.min(1, dt * 3.5); } };
}

function floodlights(): { parts: (Mesh | Sprite)[]; power(v: number): void } {
  const glow = canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(235,244,255,.55)'); g.addColorStop(0.5, 'rgba(180,205,255,.12)'); g.addColorStop(1, 'rgba(160,190,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const lamps: BufferGeometry[] = [], out: (Mesh | Sprite)[] = [], mat = new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true });
  for (const [x, y, z, ry] of [[-26, 27, -22, 0.4], [26, 27, -22, -0.4], [-47, 17, 22, 1.4], [47, 17, 22, -1.4], [-47, 17, 74, 1.7], [47, 17, 74, -1.7], [-26, 27, 124, 2.8], [26, 27, 124, -2.8]] as const) {
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 2; j++) { const g = new BoxGeometry(0.7, 0.5, 0.2); g.translate(i * 0.95, j * 0.75, 0); g.rotateY(ry); g.translate(x, y, z); lamps.push(g); }
    const s = new Sprite(mat); s.position.set(x, y + 0.4, z); s.scale.setScalar(17); out.push(s);
  }
  const bulbs = new MeshBasicMaterial({ color: '#ffffff', fog: false }); out.unshift(new Mesh(mergeGeometries(lamps), bulbs));
  return { parts: out, power: (v) => { bulbs.color.setRGB(v * 0.22, v * 0.215, v * 0.205); mat.opacity = Math.min(1, v / 10); } };
}
