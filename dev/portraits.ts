/** Photo studio for the card portraits (development only, see scripts/portraits.mjs). Not part of the game bundle. */
import { ACESFilmicToneMapping, AmbientLight, BoxGeometry, Color, DirectionalLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PMREMGenerator, Scene, SpotLight, WebGLRenderer } from 'three';
import { cardOf, CARDS, kitOf, type Card } from '../src/core/cards';
import { DT } from '../src/core/constants';
import { KeeperMotion, STANCES } from '../src/core/motion/keeperMotion';
import { ShooterMotion } from '../src/core/motion/shooterMotion';
import type { Pose } from '../src/core/types';
import { Character } from '../src/render/character';

const gl = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setClearColor(0, 0); document.body.append(gl.domElement);
const scene = new Scene(), cam = new PerspectiveCamera(24, 1, 0.1, 30);
/** Soft boxes to reflect in armour. */
function room(): Scene {
  const s = new Scene(); s.background = new Color('#10151f');
  for (const [x, y, z, w, h, c] of [[-4, 3, 3, 3, 4, 14], [4, 2, 2, 2, 5, 6], [0, 6, 0, 6, 2, 8], [0, 1, -6, 8, 1, 5]] as const) { const m = new Mesh(new BoxGeometry(w, h, 0.1), new MeshBasicMaterial({ color: new Color(c, c, c) })); m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m); }
  return s;
}
scene.environment = new PMREMGenerator(gl).fromScene(room(), 0.03).texture; scene.environmentIntensity = 0.65;
scene.add(new AmbientLight('#8fa6d6', 0.35));
const key = new DirectionalLight('#fff3e0', 2.6); key.position.set(-1.6, 3.2, 3.4); scene.add(key);
for (const x of [-2.4, 2.4]) { const rim = new SpotLight('#cfe2ff', 60, 0, 0.8, 0.5); rim.position.set(x, 2.8, -2.6); rim.target.position.set(0, 1.4, 0); scene.add(rim, rim.target); }

/** The card pose: takers celebrate, keepers wait in their own stance. */
function pose(c: Card, t: number): Pose {
  if (c.kind === 'keeper') { const k = new KeeperMotion({ stance: STANCES[c.profile.stance] }, 0.4); for (let i = 0; i < 60 + t * 60; i++) k.step(DT, -3, null); return k.pose; }
  const s = new ShooterMotion({ foot: c.profile.foot, duration: 2, angle: 0, stutters: [], bounce: 0.4, tell: 1, tellLead: 0.4, deception: { fakeX: 0, gaze: 0, shoulders: 0 } }, 'inside', c.profile.celebration);
  for (let i = 0; i < 90; i++) s.step(DT, { aim: { x: 0, y: 1 }, power: 0.5, technique: 'inside' }, true);
  return s.pose;
}

async function shoot(id: string, w: number, h: number, view: 'bust' | 'full' | 'back' = 'bust'): Promise<string> {
  const c = cardOf(id)!, p = c.profile;
  const ch = new Character({ look: p.look, kit: kitOf(c), number: p.number, name: p.name.en.split(' ').pop()!.toUpperCase(), sponsor: '', keeper: c.kind === 'keeper', art: p.art }, 'high');
  const q = pose(c, 0); ch.apply(q); ch.express(0, c.kind === 'taker' ? 0.3 + (id.length % 3) * 0.12 : 0); scene.add(ch.root); ch.root.updateMatrixWorld(true);
  const [x, , z] = q.root, head = ch.bone('head').getWorldPosition(cam.position.clone()), face = c.kind === 'keeper' ? 1 : -1;
  void x; const a = (view === 'back' ? Math.PI : 0) + (c.kind === 'keeper' ? 0.32 : -0.32) + (face > 0 ? 0 : 0), front = ch.bone('chest').getWorldDirection(cam.position.clone()), yaw = Math.atan2(front.x, front.z) + a;
  const wide = p.art?.gear.some(([k]) => ['wings', 'drums', 'manyArms', 'halo'].includes(k)), tall = p.art?.gear.some(([k]) => ['rabbitHead', 'witchHat', 'alienHead', 'dragonHead', 'flameCrest', 'santaHat', 'kabuto', 'snowmanHead', 'robotHead', 'knightHelm', 'cosmosHead', 'chefHat', 'hornHelmet', 'threeHeads', 'mouseHead', 'beetleHorn'].includes(k));
  const full = view !== 'bust', horned = p.art?.gear.some(([k]) => k === 'beetleHorn'), dist = full ? 6.4 : wide ? 2.75 : horned ? 2.6 : tall ? 2.4 : 2.05, ty = full ? 1.02 : head.y - (wide ? 0.06 : tall ? 0.03 : 0.08), tx = full ? q.root[0] : head.x * 0.6 + q.root[0] * 0.4, tz = full ? z : head.z * 0.6 + z * 0.4;
  gl.setPixelRatio(2); gl.setSize(w, h); cam.aspect = w / h; cam.position.set(tx + Math.sin(yaw) * dist, ty + (full ? 0.25 : 0.02), tz + Math.cos(yaw) * dist); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix();
  for (const l of [key]) { l.position.set(tx + Math.sin(yaw - 0.6) * 4, 3.4, tz + Math.cos(yaw - 0.6) * 4); l.target.position.set(tx, 1.4, tz); l.target.updateMatrixWorld(); }
  await gl.compileAsync(scene, cam); gl.render(scene, cam);
  const url = gl.domElement.toDataURL('image/webp', 0.86); scene.remove(ch.root); ch.dispose();
  return url;
}
(window as unknown as { studio: object }).studio = { shoot, ids: CARDS.map((c) => c.id) };

