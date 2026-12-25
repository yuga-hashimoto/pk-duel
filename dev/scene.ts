/** Development page: a CPU v CPU kick frozen at ?t= seen from ?cam=shooter|keeper|strike|net|front|menu|hero, or cam=free with x y z lx ly lz fov. */
import { DIFFICULTIES } from '../src/core/difficulty';
import { clubOf, KEEPERS, SHOOTERS } from '../src/core/roster';
import { idleInput, KickSim } from '../src/core/session';
import { habits } from '../src/core/stats';
import { initPhysics, PkWorld } from '../src/core/world';
import { heroShot, keeperShot, menuShot, replayShot, shooterShot, type Shot } from '../src/render/cameras';
import { GameView } from '../src/render/gameView';
import type { Tier } from '../src/render/quality';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
await initPhysics();
const v = new GameView(document.getElementById('c') as HTMLCanvasElement, (q.get('q') ?? 'high') as Tier); v.resize(innerWidth, innerHeight);
const s = SHOOTERS[num('s', 1)]!, k = KEEPERS[num('k', 2)]!, world = new PkWorld();
v.setPlayers({ look: s.look, kit: clubOf(s.club).outfield, number: s.number, name: 'AOI', sponsor: 'ORBEX', keeper: false }, { look: k.look, kit: clubOf(k.club).keeper, number: k.number, name: 'SILVA', sponsor: 'NAMI', keeper: true }, [clubOf(s.club).outfield, clubOf(k.club === s.club ? 'kaze' : k.club).outfield]);
if (q.has('cheer')) v.cheer(q.get('cheer') as 'taker');
const sim = new KickSim({ world, cfg: DIFFICULTIES[(q.get('d') ?? 'pro') as 'pro'], seed: num('seed', 3), habits: habits([]), pressure: 0, shooter: s, keeper: k, human: null, playerFoot: 'right' });
const until = num('t', -0.15); let n = 0;
while ((sim.phase === 'ready' || sim.t < until) && n++ < 3000) { sim.step(idleInput()); if (sim.phase === 'flight' || sim.phase === 'result') v.net.update(1 / 120, world.ball.pos); }
const pos = (p: { root: [number, number, number] }) => ({ x: p.root[0], y: p.root[1], z: p.root[2] }), a = v.aspect, S = pos(sim.shooterPose), K = pos(sim.keeperPose), cam = q.get('cam') ?? 'shooter';
const ks = keeperShot(sim.t, sim.keeper.dive?.launch ?? null, S, K, world.ball.pos, a);
const shot: Shot = cam === 'shooter' ? shooterShot(s.foot, sim.t, world.ball.pos, a) : cam === 'keeper' ? ks : cam === 'menu' ? menuShot(num('t', 0), a) : cam === 'free' ? { pos: { x: num('x', 0), y: num('y', 3), z: num('z', 20) }, look: { x: num('lx', 0), y: num('ly', 0), z: num('lz', 0) }, fov: num('fov', 40) } : cam === 'hero' ? heroShot(sim.result?.outcome === 'goal', S, K, 0, a) : replayShot(cam as 'net', world.ball.pos, K, s.foot, a);
v.setAmbience((q.get('sky') ?? 'night') as 'night'); v.pose(sim.shooterPose, sim.keeperPose, world.ball); if (cam === 'keeper') v.keeper!.opacity = ks.body; v.excite(num('ex', 0.1));
if (q.has('marks')) v.mark('shooter', [{ bone: 'hips', mode: 'arrow', on: true }, { bone: s.foot === 'right' ? 'footL' : 'footR', mode: 'ground', on: true }]);
for (let i = 0; i < 3; i++) v.frame(shot, world.ball, i ? 0.001 : 1, { netTouch: false, hand: 0, real: 0.016 });
console.info(JSON.stringify({ calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles, t: sim.t, outcome: sim.result?.outcome }));
if (q.has('turf')) { v.turf({ x: 0, y: 0, z: 11 }, 36, 2.4); for (let i = 0; i < num('turf', 8); i++) v.frame(shot, world.ball, 1 / 60, { netTouch: false, hand: 0, real: 1 / 60 }); }
if (q.has('shout')) { for (const c of [v.shooter!, v.keeper!]) c.express(0.1, num('shout', 0.8)); v.frame(shot, world.ball, 0, { netTouch: false, hand: 0, real: 0.016 }); }
/** Milliseconds, draw calls and triangles of one frame, waiting for the picture each time. */
(window as unknown as { bench: (n: number) => object }).bench = (n) => {
  const gl = v.renderer.getContext(), px = new Uint8Array(4), { info } = v.renderer, ms: number[] = []; info.autoReset = false;
  for (let i = 0; i < n; i++) { info.reset(); const from = performance.now(); v.frame(shot, world.ball, 1 / 60, { netTouch: false, hand: 0, real: 0.016 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - from); }
  return { ms: Math.round(ms.sort((x, y) => x - y)[n >> 1]!), calls: info.render.calls, tris: info.render.triangles, textures: info.memory.textures };
};
(window as unknown as { __ready: boolean }).__ready = true;
