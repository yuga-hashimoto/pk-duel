/** Development page: ?view=body|keeper|face|heads|hands|run|dive to inspect characters (face: &i= first player, &yaw=, &open= mouth, &shut= eyes). Not part of the build. */
import * as T from 'three';
import { KeeperMotion } from '../src/core/motion/keeperMotion';
import { ShooterMotion } from '../src/core/motion/shooterMotion';
import { createPose } from '../src/core/pose';
import { clubOf, KEEPERS, SHOOTERS } from '../src/core/roster';
import { Character } from '../src/render/character';

const q = new URLSearchParams(location.search), view = q.get('view') ?? 'body', detail = (q.get('lod') ?? 'high') as 'high' | 'low';
const r = new T.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true });
r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
const s = new T.Scene(); s.background = new T.Color('#2a3a34');
const cam = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 100);
s.add(new T.HemisphereLight('#cfe0ff', '#3f6b3a', 1.5));
const key = new T.DirectionalLight('#fff3dd', 2.6); key.position.set(2.5, 6, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); s.add(key);
const fill = new T.DirectionalLight('#cfe0ff', 1.1); fill.position.set(-4, 5, -4); s.add(fill);
const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: '#3c7a3c', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
const shooter = (i: number) => { const p = SHOOTERS[i]!; return new Character({ look: p.look, kit: clubOf(p.club).outfield, number: p.number, name: p.name.en.split(' ').pop()!.toUpperCase(), sponsor: 'ORBEX', keeper: false }, detail); };
const keeper = (i: number) => { const p = KEEPERS[i]!; return new Character({ look: p.look, kit: clubOf(p.club).keeper, number: p.number, name: p.name.en.split(' ').pop()!.toUpperCase(), sponsor: 'ORBEX', keeper: true }, detail); };
const rest = (() => { const p = createPose(); const a = 1.25; p.rot.upperArmL = [0, 0, -Math.sin(a / 2), Math.cos(a / 2)]; p.rot.upperArmR = [0, 0, Math.sin(a / 2), Math.cos(a / 2)]; return p; })();
const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number) => { cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix(); };
if (view === 'body') { [0, 1, 2].forEach((i) => { const c = shooter(i); c.apply(rest); c.root.position.x = (i - 1) * 1.1; c.root.rotation.y = [0.35, Math.PI, -0.5][i]!; s.add(c.root); }); look(0, 1.25, 5.2, 0, 0.95, 0, 26); }
if (view === 'keeper') { [0, 2].forEach((n, i) => { const c = keeper(n), k = new KeeperMotion(); k.step(1 / 120, -1, null); c.apply(k.pose); c.root.position.x = (i - 0.5) * 1.6; c.root.rotation.y = i ? -0.6 : 0.2; s.add(c.root); }); look(0, 1.2, 5, 0, 0.85, 0, 26); }
if (view === 'face') { const n = Number(q.get('n') ?? 3), i0 = Number(q.get('i') ?? 0), yaw = Number(q.get('yaw') ?? 0.3); for (let i = 0; i < n; i++) { const c = shooter((i0 + i) % SHOOTERS.length); c.apply(rest); c.express(Number(q.get('shut') ?? 0), Number(q.get('open') ?? 0)); c.root.position.x = (i - (n - 1) / 2) * 0.36; c.root.rotation.y = yaw; s.add(c.root); } look(0, 1.7, 2.4, 0, 1.68, 0, 12); }
if (view === 'heads') { [0, 1, 2, 3, 4, 5].forEach((n, i) => { const c = shooter(n); c.apply(rest); c.root.position.set((i % 3 - 1) * 0.55, i < 3 ? 0.36 : 0, i < 3 ? -0.4 : 0); c.root.rotation.y = (i % 3 - 1) * 0.55; s.add(c.root); }); look(0, 1.92, 3, 0, 1.88, 0, 21); }
if (view === 'hands') { const a = keeper(0), b = shooter(0); const p = createPose(); a.apply(p); b.apply(p); a.root.position.z = 0.3; b.root.position.y = 0.25; s.add(a.root, b.root); look(0.9, 1.9, 1.3, 0.75, 1.5, 0.1, 30); }
if (view === 'run') { [-0.75, -0.3, -0.13, 0, 0.1, 0.2].forEach((t, i) => { const p = SHOOTERS[1]!, m = new ShooterMotion({ foot: p.foot, duration: 2, angle: 0.45, stutters: [], bounce: 0.5, tell: 1, tellLead: 0.45, deception: { fakeX: 0, gaze: 0, shoulders: 0 } }); while (m.t < t) m.step(1 / 120, { aim: { x: 3, y: 0.4 }, power: 0.8, technique: 'instep' }); const c = shooter(i === 3 ? 1 : 1); c.apply(m.pose); c.root.position.set((i - 2.5) * 1.15 - m.pose.root[0] * 0.8, 0, -m.pose.root[2]); s.add(c.root); }); look(0, 1.3, q.has('back') ? 9.5 : -9.5, 0, 0.9, 0, 38); }
if (view === 'dive') { [0.12, 0.22, 0.34, 0.5].forEach((t, i) => { const k = new KeeperMotion(); let n = -1; k.step(1 / 120, n, null); k.commit({ x: i % 2 ? 3 : 3, y: i > 1 ? 1.9 : 0.4 }, { load: 0.2, tell: 1 }); while (n < t - 0.8) { n += 1 / 120; k.step(1 / 120, n, null); } const c = keeper(i); c.apply(k.pose); c.root.position.set((i % 2 ? 0.2 : -3.4), 0, i > 1 ? -2.4 : 0); s.add(c.root); }); look(0, 1.9, 8.5, 0, 0.9, 0, 40); }
r.render(s, cam); requestAnimationFrame(() => { r.render(s, cam); (window as unknown as { __ready: boolean }).__ready = true; });
