import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { flightVelocity, type Wobble } from './ball';
import { BALL_M, BALL_R, BOARD_FRONT_Z, BOARD_H, BOARD_X, BOARD_Z, DT, GOAL_H, GOAL_HALF_W, NET_DEPTH, POST_R, SPOT_Z, STAND_Z } from './constants';
import { Fk } from './pose';
import type { BallState, BoneName, Outcome, Pose, Vec2, Vec3 } from './types';

export type HitKind = 'glove' | 'body' | 'post' | 'ground' | 'net';
export interface Hit { kind: HitKind; speed: number; pos: Vec3; bone?: BoneName }
/** Fixed practice mannequins; only a dedicated set-piece world supplies these. */
export interface WallObstacle {x:number;z:number;radius:number;height:number}

/** Keeper collision capsules, laid on the rendered skeleton: [bone, from, to, radius]. Local coordinates of the bone. */
type Cap = readonly [BoneName, readonly [number, number, number], readonly [number, number, number], number];
const CAPS: readonly Cap[] = [
  ['head', [0, 0.04, 0.01], [0, 0.12, 0.01], 0.095],
  ['chest', [0, 0.03, 0], [0, 0.17, 0], 0.15],
  ['spine', [0, -0.02, 0], [0, 0.1, 0], 0.14],
  ['hips', [-0.06, -0.03, 0], [0.06, -0.03, 0], 0.145],
  ...(['L', 'R'] as const).flatMap((s): Cap[] => {
    const k = s === 'L' ? 1 : -1;
    return [
      [`upperArm${s}`, [0.02 * k, 0, 0], [0.27 * k, 0, 0], 0.052],
      [`foreArm${s}`, [0.01 * k, 0, 0], [0.24 * k, 0, 0], 0.045],
      [`hand${s}`, [0.05 * k, 0, 0], [0.14 * k, 0, 0], 0.1],
      [`thigh${s}`, [0, -0.06, 0], [0, -0.38, 0], 0.08],
      [`shin${s}`, [0, -0.03, 0], [0, -0.36, 0], 0.058],
      [`foot${s}`, [0, -0.03, -0.03], [0, -0.04, 0.16], 0.045],
    ];
  }),
];

const REST = { ground: 0.58, post: 0.72, glove: 0.28, body: 0.38 };
/** Rolling on cut grass costs about this much speed per second (m/s), and a little more the faster it goes. */
const GRASS = 0.75;
/** Only soft shots stick: in real matches about one save in ten is a clean catch. */
const CATCH_SPEED = 18;
let ready: Promise<void> | null = null;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());

interface Part { body: RAPIER.RigidBody; bone: BoneName; mid: Vector3; rot: Quaternion; glove: boolean }

/** Rapier world with one ball, the goal frame and the keeper's capsules. Free flight uses ball.ts exactly. */
export class PkWorld {
  readonly ball: BallState = { pos: { x: 0, y: BALL_R, z: SPOT_Z }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, quat: [0, 0, 0, 1] };
  hits: Hit[] = [];
  outcome: Outcome | null = null;
  crossing: Vec2 | null = null;
  touchedKeeper = false; touchedPost = false; touchedWall = false;
  firstTouch: BoneName | null = null;
  /** ball held by the keeper */
  held = false;
  /** the ball lies where the keeper stopped it; nothing moves it any more */
  private dead = false;

  private readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private readonly queue = new RAPIER.EventQueue(true);
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly kinds = new Map<number, HitKind>();
  private readonly wallParts = new Set<number>();
  private readonly bones = new Map<number, BoneName>();
  private readonly parts: Part[] = [];
  private readonly fk = new Fk();
  private live = false; private time = 0; private settled = 0;
  private wobble: Wobble | null = null; private slippery = false;
  private readonly prev: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly q = new Quaternion(); private readonly v = new Vector3(); private readonly v2 = new Vector3();

  constructor(wall:readonly WallObstacle[] = []) {
    const w = this.world; w.timestep = DT;
    w.integrationParameters.numSolverIterations = 6;
    const fixed = (d: RAPIER.ColliderDesc, kind: HitKind, e: number, f: number) =>
      this.kinds.set(w.createCollider(d.setRestitution(e).setFriction(f)).handle, kind);
    // The floor reaches past the whole stadium, not just the penalty area, so a rebound can never fall out of the world.
    fixed(RAPIER.ColliderDesc.cuboid(60, 0.5, 100).setTranslation(0, -0.5, 45), 'ground', REST.ground, 0.55);
    const r2 = Math.SQRT1_2, px = GOAL_HALF_W + POST_R;
    for (const s of [-1, 1]) fixed(RAPIER.ColliderDesc.cylinder((GOAL_H + 2 * POST_R) / 2, POST_R).setTranslation(s * px, GOAL_H / 2 + POST_R, 0), 'post', REST.post, 0.3);
    fixed(RAPIER.ColliderDesc.cylinder(px, POST_R).setTranslation(0, GOAL_H + POST_R, 0).setRotation({ x: 0, y: 0, z: r2, w: r2 }), 'post', REST.post, 0.3);
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, BALL_R, SPOT_Z).setCcdEnabled(true).setCanSleep(false));
    this.collider = w.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setMass(BALL_M).setFriction(0.5).setRestitution(0.6)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), this.body);
    const up = new Vector3(0, 1, 0);
    for (const [bone, a, b, r] of CAPS) {
      const va = new Vector3(...a), vb = new Vector3(...b), axis = vb.clone().sub(va), half = axis.length() / 2;
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -5, -5));
      const glove = bone.startsWith('hand');
      const c = w.createCollider(RAPIER.ColliderDesc.capsule(half, r).setRestitution(glove ? REST.glove : REST.body).setFriction(glove ? 0.9 : 0.5), body);
      this.kinds.set(c.handle, glove ? 'glove' : 'body'); this.bones.set(c.handle, bone);
      this.parts.push({ body, bone, glove, mid: va.clone().add(vb).multiplyScalar(0.5), rot: new Quaternion().setFromUnitVectors(up, axis.normalize()) });
    }
    // Added last, so that the handles of everything a kick can be decided by stay as they were.
    fixed(RAPIER.ColliderDesc.cuboid(BOARD_X, BOARD_H / 2, 0.05).setTranslation(0, BOARD_H / 2, BOARD_Z - 0.05), 'ground', 0.3, 0.5);
    fixed(RAPIER.ColliderDesc.cuboid(BOARD_X, BOARD_H / 2, 0.05).setTranslation(0, BOARD_H / 2, BOARD_FRONT_Z + 0.05), 'ground', 0.3, 0.5);
    for (const s of [-1, 1]) fixed(RAPIER.ColliderDesc.cuboid(0.05, BOARD_H / 2, 60).setTranslation(s * (BOARD_X + 0.05), BOARD_H / 2, 50), 'ground', 0.3, 0.5);
    for(const d of wall){
      const handle=w.createCollider(RAPIER.ColliderDesc.capsule(d.height/2-d.radius,d.radius).setTranslation(d.x,d.height/2,d.z).setRestitution(.25).setFriction(.5)).handle;
      this.kinds.set(handle,'body');this.wallParts.add(handle);
    }
    this.reset();
  }

  reset(): void {
    Object.assign(this.ball.pos, { x: 0, y: BALL_R, z: SPOT_Z });
    Object.assign(this.ball.vel, { x: 0, y: 0, z: 0 }); Object.assign(this.ball.spin, { x: 0, y: 0, z: 0 });
    this.ball.quat = [0, 0, 0, 1];
    this.outcome = null; this.crossing = null; this.firstTouch = null; this.touchedKeeper = this.touchedPost = this.touchedWall = this.held = this.dead = this.live = false;
    this.time = this.settled = 0; this.hits = []; this.netHit = this.inside = false; this.wobble = null;
    this.body.setTranslation(this.ball.pos, true); this.body.setLinvel(this.ball.vel, true); this.body.setAngvel(this.ball.spin, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    for (const p of this.parts) p.body.setTranslation({ x: 0, y: -5, z: -5 }, true);
  }

  /** Place a not-yet-live ball at the exact contact pose of a practice cross.
   * Normal PKs still use reset() and the penalty spot. */
  placeBall(pos:Vec3,quat:BallState['quat']):void {
    if(this.live)return;
    Object.assign(this.ball.pos,pos);this.ball.quat=[...quat];
    this.body.setTranslation(pos,true);this.body.setRotation({x:quat[0],y:quat[1],z:quat[2],w:quat[3]},true);
  }

  /** `slippery`: a ball that jumps out of the gloves (no spin, or struck very hard) can be parried but not held. */
  kick(vel: Vec3, spin: Vec3, o: { wobble?: Wobble | null; slippery?: boolean } = {}): void {
    this.live = true; this.wobble = o.wobble ?? null; this.slippery = o.slippery ?? false;
    Object.assign(this.ball.vel, vel); Object.assign(this.ball.spin, spin);
  }

  /** Moves the keeper's capsules onto the pose that is being rendered. */
  setKeeper(pose: Pose, teleport = false): void {
    this.fk.update(pose);
    for (const p of this.parts) {
      const rot = this.fk.rot[p.bone];
      this.v.copy(p.mid).applyQuaternion(rot).add(this.fk.pos[p.bone]);
      this.q.copy(rot).multiply(p.rot);
      if (teleport) { p.body.setTranslation(this.v, true); p.body.setRotation(this.q, true); }
      p.body.setNextKinematicTranslation(this.v); p.body.setNextKinematicRotation(this.q);
    }
  }

  step(): void {
    this.hits.length = 0;
    const { ball, body } = this, { pos, vel, spin } = ball;
    if (!this.live) { this.world.step(this.queue); body.setTranslation(pos, true); body.setLinvel(vel, true); this.queue.clear(); return; }
    this.time += DT;
    if (this.held) { this.carry(); this.world.step(this.queue); this.queue.clear(); return; }
    if (this.dead) { vel.x = vel.y = vel.z = spin.x = spin.y = spin.z = 0; pos.y += (Math.max(BALL_R, pos.y) - pos.y) * 0.2; body.setTranslation(pos, true); body.setLinvel(vel, true); body.setAngvel(spin, true); this.world.step(this.queue); this.queue.clear(); return; }
    Object.assign(this.prev, pos);
    const before = Math.hypot(vel.x, vel.y, vel.z), bv = { ...vel };
    const rolling = pos.y < BALL_R + 0.012 && Math.abs(vel.y) < 0.5;
    if (rolling) { const run = Math.hypot(vel.x, vel.z), k = run > 0 ? Math.max(0, 1 - ((GRASS + run * 0.14) * DT) / run) : 0; vel.x *= k; vel.z *= k; vel.y -= 9.81 * DT; } else flightVelocity(vel, spin, DT, this.touchedKeeper || this.touchedPost || this.touchedWall ? null : this.wobble, this.time - DT);
    body.setLinvel(vel, true); body.setAngvel(spin, true);
    this.world.step(this.queue);
    const p = body.translation(), v = body.linvel(), w = body.angvel(), r = body.rotation();
    Object.assign(pos, { x: p.x, y: p.y, z: p.z }); Object.assign(vel, { x: v.x, y: v.y, z: v.z }); Object.assign(spin, { x: w.x, y: w.y, z: w.z });
    const g = ball.quat; g[0] = r.x; g[1] = r.y; g[2] = r.z; g[3] = r.w;
    this.cross();
    this.net();
    this.behind();
    // The engine names two touches of one step in an order that depends on earlier kicks; phones and server have to agree on the first one.
    const touched: number[] = []; this.queue.drainCollisionEvents((a, b, started) => { if (started) touched.push(a === this.collider.handle ? b : a); });
    for (const handle of touched.sort((a, b) => a - b)) this.contact(handle, before, bv);
    this.judge();
  }

  private contact(handle: number, speed: number, before: Vec3): void {
    const kind = this.kinds.get(handle);
    if (!kind) return;
    const { pos, vel } = this.ball;
    const change = Math.hypot(vel.x - before.x, vel.y - before.y, vel.z - before.z);
    const bone = this.bones.get(handle);
    this.hits.push({ kind, speed: Math.min(speed, change), pos: { ...pos }, ...(bone ? { bone } : {}) });
    if(this.wallParts.has(handle)){this.touchedWall=true;return;}
    if (kind === 'post') this.touchedPost = true;
    if (kind !== 'glove' && kind !== 'body') return;
    this.touchedKeeper = true; this.firstTouch ??= bone ?? null;
    if (kind === 'glove' && !this.slippery && speed < CATCH_SPEED && this.outcome === null && this.bothHandsNear()) { this.held = true; this.outcome = 'saved'; }
  }

  private bothHandsNear(): boolean {
    const { pos } = this.ball;
    return (['handL', 'handR'] as const).every((b) => {
      this.fk.point(b, b === 'handL' ? 0.09 : -0.09, 0, 0, this.v);
      return Math.hypot(this.v.x - pos.x, this.v.y - pos.y, this.v.z - pos.z) < 0.27;
    });
  }

  private handNear(reach: number): boolean {
    const { pos } = this.ball;
    return (['handL', 'handR'] as const).some((b) => { this.fk.point(b, b === 'handL' ? 0.09 : -0.09, 0, 0, this.v); return Math.hypot(this.v.x - pos.x, this.v.y - pos.y, this.v.z - pos.z) < reach; });
  }

  private carry(): void {
    this.fk.point('handL', 0.1, 0, 0, this.v); this.fk.point('handR', -0.1, 0, 0, this.v2);
    this.v.add(this.v2).multiplyScalar(0.5); this.v.z += 0.07;
    const { pos, vel } = this.ball, k = 0.35;
    vel.x = vel.y = vel.z = 0;
    pos.x += (this.v.x - pos.x) * k; pos.y += (Math.max(BALL_R, this.v.y) - pos.y) * k; pos.z += (this.v.z - pos.z) * k;
    this.body.setTranslation(pos, true); this.body.setLinvel(vel, true);
  }

  /** Records the goal-line crossing and whether the whole ball went inside the frame. */
  private cross(): void {
    const { pos } = this.ball, { prev } = this;
    if (prev.z <= 0 || pos.z > 0) return;
    const f = prev.z / (prev.z - pos.z);
    const x = prev.x + (pos.x - prev.x) * f, y = prev.y + (pos.y - prev.y) * f;
    if (!this.crossing) this.crossing = { x, y };
    // Judge the point where the ball crossed the line, not where the step ended.
    this.inside = Math.abs(x) < GOAL_HALF_W && y < GOAL_H;
    this.netHit = false;
  }

  /** Net as soft planes: takes the speed out and lets the ball drop. */
  private net(): void {
    const { pos, vel } = this.ball;
    if (!this.inside || pos.z > -BALL_R) return;
    // The drawn net slopes from the ground (z=-2.0) up to the roof (z=-1.1).
    const back = -NET_DEPTH + (NET_DEPTH - 1.1) * (Math.min(GOAL_H, Math.max(0, pos.y)) / GOAL_H) + BALL_R;
    const side = GOAL_HALF_W - BALL_R, roof = GOAL_H - BALL_R;
    const penZ = back - pos.z, penX = Math.abs(pos.x) - side, penY = pos.y - roof;
    if (penZ <= 0 && penX <= 0 && penY <= 0) return;
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    if (speed > 2 && !this.netHit) { this.netHit = true; this.hits.push({ kind: 'net', speed, pos: { ...pos } }); }
    // The net absorbs the normal speed and holds the ball; it can never pass through it, even at full power.
    if (penZ > 0) { pos.z = back; if (vel.z < 0) vel.z = 0; }
    if (penX > 0) { const sx = Math.sign(pos.x) || 1; pos.x = sx * side; if (sx * vel.x > 0) vel.x = 0; }
    if (penY > 0) { pos.y = roof; if (vel.y > 0) vel.y = 0; }
    const k = Math.exp(-3 * DT); vel.x *= k; vel.z *= k;
    this.body.setTranslation(pos, true); this.body.setLinvel(vel, true);
  }
  /** Behind the goal: the net holds from outside too, and the crowd keeps what flies into it. */
  private behind(): void {
    const { pos, vel } = this.ball, { prev } = this;
    // Beyond the advertising boards the stands catch a ball that flew over them.
    if (pos.z < STAND_Z || Math.abs(pos.x) > BOARD_X + 4 || pos.z > BOARD_FRONT_Z + 4) {
      const k = Math.exp(-9 * DT); vel.x *= k; vel.z *= k; this.body.setLinvel(vel, true); return;
    }
    const x = GOAL_HALF_W + 2 * POST_R + BALL_R, y = GOAL_H + 2 * POST_R + BALL_R, z = -NET_DEPTH - BALL_R;
    const within = (p: Vec3) => Math.abs(p.x) < x && p.y < y && p.z < -BALL_R && p.z > z;
    if (this.inside || !within(pos) || within(prev)) return;
    const axis = Math.abs(prev.x) >= x ? 'x' : prev.y >= y ? 'y' : prev.z <= z ? 'z' : null;
    if (!axis) return; // past the post from the front
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    if (speed > 2) this.hits.push({ kind: 'net', speed, pos: { ...pos } });
    pos[axis] = axis === 'x' ? Math.sign(prev.x) * x : axis === 'y' ? y : z;
    vel.x *= 0.7; vel.y *= 0.7; vel.z *= 0.7; vel[axis] *= -0.2;
    this.body.setTranslation(pos, true); this.body.setLinvel(vel, true);
  }
  private netHit = false;
  /** the ball entered through the mouth (not around the post) */
  private inside = false;

  private judge(): void {
    const { pos, vel } = this.ball;
    if (this.outcome !== null) return;
    // Whole ball over the line, between the posts and under the bar.
    if (pos.z < -BALL_R && this.inside) { this.outcome = 'goal'; return; }
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    const failed: Outcome = this.touchedKeeper ? 'saved' : this.touchedPost ? 'post' : 'miss';
    if (pos.z < -BALL_R - 0.05 && !this.inside) this.outcome = failed;
    else if ((this.touchedKeeper || this.touchedPost) && vel.z > 0.6 && pos.z > 0.75) this.outcome = failed;
    else {
      this.settled = speed < 0.5 ? this.settled + DT : 0;
      if (this.settled > 0.35 || this.time > 3.5) {
        this.outcome = failed;
        // A ball that came to rest at the keeper is dead: gathered up if a hand is there, otherwise left where it lies. Getting up must not roll it into the net after all.
        if (this.settled > 0.35 && this.touchedKeeper) { if (this.handNear(0.6)) this.held = true; else this.dead = true; }
      }
    }
  }

  dispose(): void { this.queue.free(); this.world.free(); }
}
