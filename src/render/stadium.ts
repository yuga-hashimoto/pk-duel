import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LineSegments, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FANS, paintFans } from './fans';
import { AMBIENCES, type Ambience, type AmbienceName } from './ambience';
import { BOARD_FRONT_Z, BOARD_X, BOARD_Z } from '../core/constants';
import { hash } from './noise';
import { buildPitch } from './pitch';
import type { QualitySpec } from './quality';

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): CanvasTexture => {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
};

const SIGNAGE = ['PENALTY DUEL', 'TRAINING', 'MATCH DAY', 'PLAY FAIR', 'HOME', 'AWAY', 'GOAL', 'KEEP FOCUS'];
function boards(): { group: Group; mats: MeshBasicMaterial[]; update(dt: number): void } {
  const g = new Group(), mats: MeshBasicMaterial[] = [];
  const strip = (dim: boolean) => canvas(2048, 128, (c) => {
    c.fillStyle = dim ? '#0a1222' : '#0c1a36'; c.fillRect(0, 0, 2048, 128); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { c.font = 'italic 800 74px "Avenir Next Condensed","Arial Narrow",sans-serif'; c.fillStyle = dim ? '#3b527c' : ['#dfe9ff', '#c8ff2e', '#ffd35a', '#7fe0ff'][i]!; c.fillText(SIGNAGE[(i + (dim ? 4 : 0)) % 8]!, 256 + i * 512, 68); }
  }, true);
  const add = (w: number, x: number, z: number, ry: number, dim: boolean) => {
    const t = strip(dim); t.repeat.x = Math.round(w / 3.6) / 4; // whole signs only
    const mat = new MeshBasicMaterial({ map: t }); mats.push(mat); const m = new Mesh(new PlaneGeometry(w, 0.9), mat); m.position.set(x, 0.47, z); m.rotation.y = ry; g.add(m);
  };
  add(25.2, 0, BOARD_Z, 0, true); add(25.2, -25.2, BOARD_Z, 0, false); add(25.2, 25.2, BOARD_Z, 0, false);
  add(112, -BOARD_X, 50, Math.PI / 2, false); add(112, BOARD_X, 50, -Math.PI / 2, false); add(75, 0, BOARD_FRONT_Z, Math.PI, false);
  // The adverts at the sides move on by one brand every few seconds; the board behind the goal stays calm.
  let time = 0; const live = mats.slice(1);
  return { group: g, mats, update: (dt) => { time += dt; const n = Math.floor(time / 9), u = Math.min(1, (time / 9 - n) * 9 / 0.7), x = (n + u * u * (3 - 2 * u)) / 4; for (const m of live) m.map!.offset.x = x % 1; } };
}

interface Stand { x: number; z: number; ry: number; w: number; rows: number; y: number; back: number }
const STANDS: readonly Stand[] = [
  { x: 0, z: -9.5, ry: 0, w: 74, rows: 22, y: 1.2, back: 0 }, { x: 0, z: -29, ry: 0, w: 86, rows: 16, y: 14.5, back: 1 },
  { x: -41, z: 50, ry: Math.PI / 2, w: 112, rows: 18, y: 1.2, back: 0 }, { x: 41, z: 50, ry: -Math.PI / 2, w: 112, rows: 18, y: 1.2, back: 0 },
  { x: 0, z: 113.5, ry: Math.PI, w: 74, rows: 20, y: 1.2, back: 0 }, { x: 0, z: 131, ry: Math.PI, w: 86, rows: 14, y: 13.5, back: 1 },
];
const RUN = 0.82, RISE = 0.5, SEAT = 0.56;
/** seats from one aisle to the next, the aisle itself takes two of them */
const BLOCK = 28;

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
    const uv = deck.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (s.w / (BLOCK * SEAT)), uv.getY(i) * ((s.rows * RUN) / 8.2));
    for (const g of [deck, wall]) { g.applyMatrix4(R.makeRotationY(s.ry)).applyMatrix4(M.makeTranslation(s.x, 0, s.z)); (g === deck ? decks : steps).push(g); }
  }
  // Dim painted people behind the instanced ones: sections without instances still look full. The aisle runs down the left edge.
  const packed = canvas(1024, 512, (c) => {
    c.fillStyle = '#12161f'; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 1500; i++) { const x = 84 + hash(i) * 930, y = Math.floor(hash(i + 0.5) * 10) * 51.2 + 30, l = 20 + hash(i + 3) * 24; c.fillStyle = `hsl(${hash(i + 7) * 360} ${6 + hash(i + 2) * 22}% ${l}%)`; c.beginPath(); c.ellipse(x, y + 12, 14, 18, 0, 0, 7); c.fill(); c.fillStyle = `hsl(${18 + hash(i + 8) * 10} 34% ${22 + hash(i + 4) * 30}%)`; c.beginPath(); c.ellipse(x, y - 10, 6, 8, 0, 0, 7); c.fill(); }
    c.fillStyle = '#6d7484'; c.fillRect(6, 0, 62, 512); for (let y = 0; y < 512; y += 25.6) { c.fillStyle = '#2b303c'; c.fillRect(6, y, 62, 7); c.fillStyle = '#b9a24a'; c.fillRect(6, y + 7, 62, 2.5); } c.fillStyle = '#aab2c0'; c.fillRect(2, 0, 3, 512); c.fillRect(69, 0, 3, 512);
  }, true);
  const deckMat = new MeshBasicMaterial({ map: packed }); far.add(new Mesh(mergeGeometries(decks), deckMat));
  for (const [w, x, z, ry] of [[96, 0, -44, 0], [96, 0, 146, 0], [190, -58, 50, Math.PI / 2], [190, 58, 50, Math.PI / 2]] as const) {
    const roof = new BoxGeometry(w, 0.8, 26); roof.rotateX(ry ? 0 : z < 0 ? 0.08 : -0.08); roof.applyMatrix4(R.makeRotationY(ry)); roof.translate(x * 0.98, ry ? 17 : 30, z + (ry ? 0 : z < 0 ? 12 : -12)); steps.push(roof);
  }
  // Closed bowl: back walls up to the roofs, so the sky shows above the stadium and not through it.
  for (const [w, h, x, z, ry] of [[130, 36, 0, -47, 0], [130, 36, 0, 149, 0], [200, 21, -59, 50, Math.PI / 2], [200, 21, 59, 50, Math.PI / 2], [46, 24, -48, -30, 0.8], [46, 24, 48, -30, -0.8], [46, 24, -48, 132, -0.8], [46, 24, 48, 132, 0.8]] as const) { const wall = new BoxGeometry(w, h, 0.6); wall.applyMatrix4(R.makeRotationY(ry)); wall.translate(x, h / 2 - 1, z); steps.push(wall); }
  far.add(new Mesh(mergeGeometries(steps), concrete));

  // Lit rooms behind the last row and a band of light along the upper tier.
  const rooms = canvas(1024, 64, (c) => { c.fillStyle = '#0b0d12'; c.fillRect(0, 0, 1024, 64); for (let i = 0; i < 32; i++) { const on = hash(i + 0.7), g = c.createLinearGradient(0, 4, 0, 60); g.addColorStop(0, `rgba(255,${206 + on * 40},${140 + on * 90},${0.35 + on * 0.6})`); g.addColorStop(1, 'rgba(150,96,50,.35)'); c.fillStyle = g; c.fillRect(i * 32 + 2, 4, 28, 56); if (on > 0.35) { c.fillStyle = 'rgba(20,14,10,.8)'; c.beginPath(); c.ellipse(i * 32 + 8 + on * 14, 58, 5, 24, 0, 0, 7); c.fill(); } } }, true);
  const roomMat = new MeshBasicMaterial({ map: rooms }), band = canvas(2048, 64, (c) => { const g = c.createLinearGradient(0, 0, 2048, 0); for (const [at, col] of [[0, '#143a9c'], [0.25, '#0e1c44'], [0.5, '#143a9c'], [0.75, '#0e1c44'], [1, '#143a9c']] as const) g.addColorStop(at, col); c.fillStyle = g; c.fillRect(0, 0, 2048, 64); c.font = 'italic 800 44px "Avenir Next Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#c9dcff'; for (let i = 0; i < 4; i++) c.fillText(i % 2 ? 'PENALTY NIGHT' : 'PK STARS', 256 + i * 512, 34); }, true);
  const bandMat = new MeshBasicMaterial({ map: band });
  for (const [w, x, y, z, ry] of [[74, 0, 12.1, -28.2, 0], [112, -56.1, 11.2, 50, Math.PI / 2], [112, 56.1, 11.2, 50, -Math.PI / 2], [74, 0, 11.6, 130.4, Math.PI]] as const) { const m = new Mesh(new PlaneGeometry(w, 1.5), roomMat), u = m.geometry.getAttribute('uv'); for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * (w / 74)); m.position.set(x, y, z); m.rotation.y = ry; far.add(m); }
  for (const [y, z, ry] of [[13.7, -28.45, 0], [12.7, 130.45, Math.PI]] as const) { const m = new Mesh(new PlaneGeometry(86, 0.95), bandMat); m.position.set(0, y, z); m.rotation.y = ry; far.add(m); }

  const c = crowd(q), cloth = flags(); far.add(c.mesh, cloth.mesh);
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
    c.light(people); cloth.light(people); deckMat.color.copy(people).multiplyScalar(0.62); for (const m of led.mats) m.color.setScalar(a.boards); bandMat.color.setScalar(a.boards * 0.8); roomMat.color.setScalar(0.45 + a.boards * 0.5); lamps.power(a.lamps, q.glow > 0);
    wet.mesh.visible = n === 'rain'; renderer.toneMappingExposure = a.exposure;
    if (q.reflections) { env?.dispose(); env = reflections(renderer, a); scene.environment = env.texture; scene.environmentIntensity = a.reflect; }
    pitch.look(a.grass, a.wet, env?.texture ?? null);
  };
  setAmbience('night');
  return { far, setAmbience, excite: c.excite, update: (dt) => { c.update(dt); cloth.update(dt); led.update(dt); pitch.update(dt); wet.update(dt); } };
}

const CLUB = ['#1c3f9c', '#1c3f9c', '#2a57c4', '#17337f', '#dfe3ea'], AWAY = ['#a3262c', '#b7352f', '#8c2430', '#701c26', '#e6dccb'];
/** Mostly dark jackets, a few bright ones: what a real end looks like. */
const COATS = ['#1d2230', '#20283c', '#2d3340', '#3a3f4a', '#14161c', '#262a33', '#3d4454', '#c9c7c0', '#4b5262', '#59616e', '#6b5a45', '#2b4239', '#5a2f33', '#a5863f', '#39506f', '#1a1c22'];

function crowd(q: QualitySpec): { mesh: InstancedMesh; excite(v: number): void; update(dt: number): void; light(c: Color): void } {
  const seats: { x: number; y: number; z: number; ry: number; key: number; stand: number; row: number; lx: number }[] = [];
  STANDS.forEach((s, n) => {
    const cos = Math.cos(s.ry), sin = Math.sin(s.ry), cols = Math.floor(s.w / SEAT);
    for (let r = 0; r < s.rows; r++) for (let i = 0; i < cols; i++) {
      const id = n * 100000 + r * 1000 + i; if (hash(id) < 0.045 || i % BLOCK < 2) continue;
      const lx = (i + 0.5) * SEAT - s.w / 2 + (hash(id + 0.3) - 0.5) * 0.16, lz = -r * RUN - 0.4 + (hash(id + 0.6) - 0.5) * 0.16;
      // Fill what the shooter looks at first; far corners last.
      const view = n === 0 ? r * 1.2 + Math.abs(lx) * 0.55 : n === 1 ? 18 + r + Math.abs(lx) * 0.5 : n === 4 ? 12 + r + Math.abs(lx) * 0.5 : 30 + r + Math.abs(lx) * 0.4;
      seats.push({ x: s.x + lx * cos + lz * sin, y: s.y + r * RISE - 0.1, z: s.z - lx * sin + lz * cos, ry: s.ry, key: view + hash(id + 0.9) * 14, stand: n, row: r / s.rows, lx });
    }
  });
  seats.sort((a, b) => a.key - b.key);
  const n = Math.min(q.crowd, seats.length), geo = new PlaneGeometry(0.72, 1.36); geo.translate(0, 0.68, 0);
  const mat = new MeshBasicMaterial({ map: canvas(FANS.cols * FANS.cell, FANS.rows * FANS.tall, paintFans) as Texture, alphaTest: 0.5, side: DoubleSide });
  const uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uLight: { value: new Color(1, 1, 1) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; uniform float uTime; uniform float uExcite; varying float vFlash; varying vec2 vOn;')
      .replace('#include <uv_vertex>', `
        float cell = floor(seed * 16.0); float up = step(fract(seed * 91.7), uExcite * 1.15 - 0.12);
        vMapUv = vec2((uv.x + mod(cell, 8.0)) / 8.0, (uv.y + (1.0 - up) * 2.0 + 1.0 - floor(cell / 8.0)) / 4.0); vOn = uv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = seed * 61.0, tall = 0.94 + 0.12 * fract(seed * 37.0);
        transformed *= vec3(fract(seed * 53.0) < 0.5 ? -1.0 : 1.0, tall, 1.0);
        vFlash = step(0.99955 - 0.0012 * uExcite, fract(sin(floor(uTime * 9.0) * 12.99 + seed * 913.7) * 43758.5)); // phones and cameras
        transformed.x += sin(uTime * (0.6 + fract(seed * 7.0)) + ph) * 0.03 * uv.y;
        transformed.y += abs(sin(uTime * (6.0 + fract(seed * 13.0) * 2.5) + ph)) * 0.24 * uExcite * up;`);
    // Clothes are painted grey: tint only colourless texels, so faces keep their skin tone.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLight; varying float vFlash; varying vec2 vOn;').replace('#include <color_fragment>', `
        float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float cloth = 1.0 - smoothstep(0.02, 0.10, hi - lo), lit = max(vColor.r, max(vColor.g, vColor.b));
        // Colour of the coat, and in its length how much light reaches this row.
        diffuseColor.rgb = mix(diffuseColor.rgb * vLit, diffuseColor.rgb * vColor.rgb, cloth) * uLight + vFlash * smoothstep(0.13, 0.0, length((vOn - vec2(0.55, 0.60)) * vec2(0.72, 1.36))) * vec3(38.0, 42.0, 50.0);`.replace(', lit = max(vColor.r, max(vColor.g, vColor.b))', ''));
    sh.vertexShader = sh.vertexShader.replace('varying float vFlash;', 'attribute float lit; varying float vLit; varying float vFlash;').replace('#include <begin_vertex>', 'vLit = lit;\n#include <begin_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('varying float vFlash;', 'varying float vLit; varying float vFlash;');
  };
  const mesh = new InstancedMesh(geo, mat, n), m = new Matrix4(), t = new Matrix4(), seed = new Float32Array(n), lit = new Float32Array(n), col = new Color();
  for (let i = 0; i < n; i++) {
    const s = seats[i]!, pick = hash(i + 0.21), of = (l: readonly string[]) => l[Math.floor(hash(i + 0.77) * l.length)]!; m.makeRotationY(s.ry).premultiply(t.makeTranslation(s.x, s.y, s.z)); mesh.setMatrixAt(i, m);
    // Supporters sit together: the home end behind the goal, the visitors at the other end.
    const fans = s.stand < 2 ? 0.42 + 0.2 * Math.sin(s.lx * 0.21 + 1) : s.stand > 3 ? 0.45 : 0.14;
    seed[i] = hash(i * 1.37); lit[i] = (1.12 - 0.5 * s.row) * (s.stand === 1 || s.stand === 5 ? 0.78 : 1) * (0.8 + 0.4 * hash(i + 0.4));
    col.set(pick < fans ? of(s.stand > 3 ? AWAY : CLUB) : of(COATS)).multiplyScalar(lit[i]! * 1.25); mesh.setColorAt(i, col);
  }
  geo.setAttribute('seed', new InstancedBufferAttribute(seed, 1)); geo.setAttribute('lit', new InstancedBufferAttribute(lit, 1));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  let goal = 0.08;
  return { mesh, light: (l) => { uniforms.uLight.value.copy(l); }, excite: (v) => { goal = v; }, update: (dt) => { uniforms.uTime.value += dt; uniforms.uExcite.value += (goal - uniforms.uExcite.value) * Math.min(1, dt * 3.5); } };
}

/** Big flags that are swung over the heads of both ends, never right behind the goal. */
function flags(): { mesh: InstancedMesh; update(dt: number): void; light(c: Color): void } {
  const at: [number, number, number, number][] = []; for (const [x, r] of [[-24, 9], [-17.5, 13], [-11, 7], [-8.5, 16], [9.5, 12], [13, 8], [19, 15], [27, 10]] as const) { at.push([x, r, -9.5, 0]); at.push([x + 2, r, 113.5, 1]); }
  const cloth = new PlaneGeometry(2.6, 1.7, 14, 5); cloth.translate(1.3, 2.5, 0); const pole = new BoxGeometry(0.05, 3.4, 0.05); pole.translate(0, 1.7, 0);
  const g = mergeGeometries([cloth, pole]), hold = new Float32Array(g.getAttribute('position').count), p = g.getAttribute('position'); for (let i = 0; i < hold.length; i++) hold[i] = p.getX(i) > 0.03 ? p.getX(i) / 2.6 : 0; g.setAttribute('hang', new BufferAttribute(hold, 1));
  const u = { uTime: { value: 0 } }, mat = new MeshBasicMaterial({ side: DoubleSide }), mesh = new InstancedMesh(g, mat, at.length), m = new Matrix4();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float hang; uniform float uTime; varying float vFold;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = float(gl_InstanceID) * 2.1, w = uTime * 5.2 + ph - hang * 7.0, sway = sin(uTime * 1.5 + ph) * 0.62;
      transformed.z += sin(w) * 0.26 * hang; transformed.y += -0.35 * hang * hang + cos(w * 0.7) * 0.10 * hang; vFold = cos(w) * hang;
      transformed.xy = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * transformed.xy;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.78 + 0.34 * vFold;');
  };
  at.forEach(([x, r, z, end], i) => { const back = r * RUN + 0.3; m.makeTranslation(x, 1.2 + r * RISE + 0.5, end ? z + back : z - back); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new Color(end ? ['#b7352f', '#e9e2d2', '#8c2430'][i % 3]! : ['#2a57c4', '#e9edf6', '#1c3f9c'][(i >> 1) % 3]!)); });
  mesh.frustumCulled = false; return { mesh, light: (c) => { mat.color.copy(c); }, update: (dt) => { u.uTime.value += dt; } };
}

/** Strips of lamps under the front edge of all four roofs. */
function floodlights(): { parts: (Mesh | Sprite)[]; power(v: number, bloom: boolean): void } {
  const glow = canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(235,244,255,.42)'); g.addColorStop(0.4, 'rgba(190,212,255,.10)'); g.addColorStop(1, 'rgba(160,190,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const lamps: BufferGeometry[] = [], cases: BufferGeometry[] = [], out: (Mesh | Sprite)[] = [], mat = new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true });
  const at: [number, number, number, number][] = []; for (const x of [-33, -19.8, -6.6, 6.6, 19.8, 33]) at.push([x, 28.1, -18.6, 0], [x, 28.1, 120.6, Math.PI]); for (let z = -4; z < 112; z += 14.5) at.push([-43.3, 16, z, Math.PI / 2], [43.3, 16, z, -Math.PI / 2]);
  for (const [x, y, z, ry] of at) {
    const put = (g: BufferGeometry, l: BufferGeometry[]) => { g.rotateX(0.62); g.rotateY(ry); g.translate(x, y, z); l.push(g); };
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 2; j++) { const g = new BoxGeometry(0.62, 0.4, 0.12); g.translate(i * 0.86, j * 0.58 - 0.29, 0.1); put(g, lamps); }
    put(new BoxGeometry(8, 1.35, 0.16), cases);
    const s = new Sprite(mat); s.position.set(x, y, z); s.scale.setScalar(11); out.push(s);
  }
  const bulbs = new MeshBasicMaterial({ color: '#ffffff', fog: false }); out.unshift(new Mesh(mergeGeometries(lamps), bulbs), new Mesh(mergeGeometries(cases), new MeshBasicMaterial({ color: '#0a0c10' })));
  return { parts: out, power: (v, bloom) => { bulbs.color.setRGB(v * 0.5, v * 0.49, v * 0.465); mat.opacity = Math.min(1, v / 10) * (bloom ? 0.5 : 0.85); } };
}

