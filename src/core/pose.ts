import { Quaternion, Vector3 } from 'three';
import { BONES } from './rig';
import type { BoneName, Pose } from './types';

export type Side = 'L' | 'R';
export type JointMap<T> = Record<BoneName, T>;

const byName = <T>(f: (n: BoneName) => T) => Object.fromEntries(BONES.map((b) => [b.name, f(b.name)])) as JointMap<T>;

export const createPose = (): Pose => ({ root: [0, 0.95, 0], rot: byName(() => [0, 0, 0, 1]), scale: 1 });

export function copyPose(from: Pose, to: Pose): Pose {
  to.scale = from.scale;
  for (let i = 0; i < 3; i++) to.root[i] = from.root[i]!;
  for (const b of BONES) { const a = from.rot[b.name], c = to.rot[b.name]; c[0] = a[0]; c[1] = a[1]; c[2] = a[2]; c[3] = a[3]; }
  return to;
}

const qa = new Quaternion(), qb = new Quaternion();
/** Interpolates two poses (render interpolation and replay). */
export function lerpPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
  out.scale = a.scale + (b.scale - a.scale) * t;
  for (let i = 0; i < 3; i++) out.root[i] = a.root[i]! + (b.root[i]! - a.root[i]!) * t;
  for (const { name } of BONES) {
    qa.fromArray(a.rot[name]).slerp(qb.fromArray(b.rot[name]), t);
    const o = out.rot[name]; o[0] = qa.x; o[1] = qa.y; o[2] = qa.z; o[3] = qa.w;
  }
  return out;
}

const SWAP: JointMap<BoneName> = byName((n) =>
  (n.endsWith('L') ? n.slice(0, -1) + 'R' : n.endsWith('R') ? n.slice(0, -1) + 'L' : n) as BoneName);
/** Mirror across the x=0 plane (used for left-footers). Rest pose is symmetric, so this is exact. */
export function mirrorPose(src: Pose, out: Pose): Pose {
  out.scale = src.scale; out.root[0] = -src.root[0]; out.root[1] = src.root[1]; out.root[2] = src.root[2];
  for (const { name } of BONES) {
    const a = src.rot[SWAP[name]], o = out.rot[name];
    o[0] = a[0]; o[1] = -a[1]; o[2] = -a[2]; o[3] = a[3];
  }
  return out;
}

/** Makes the finished body taller or shorter about a point on the ground; the skeleton is always solved at 1.83 m. */
export function scalePose(p: Pose, s: number, originZ: number): Pose {
  p.scale = s; p.root[0] *= s; p.root[1] *= s; p.root[2] = originZ + (p.root[2] - originZ) * s;
  return p;
}

const OFFSETS = byName((n) => new Vector3(...BONES.find((b) => b.name === n)!.offset));

/** World-space joints of a pose. Allocation free after construction. */
export class Fk {
  readonly pos = byName(() => new Vector3());
  readonly rot = byName(() => new Quaternion());
  update(pose: Pose): this {
    this.scale = pose.scale;
    for (const b of BONES) {
      const p = this.pos[b.name], q = this.rot[b.name];
      q.fromArray(pose.rot[b.name]);
      if (!b.parent) { p.fromArray(pose.root); continue; }
      const pq = this.rot[b.parent];
      p.copy(OFFSETS[b.name]).multiplyScalar(pose.scale).applyQuaternion(pq).add(this.pos[b.parent]);
      q.premultiply(pq);
    }
    return this;
  }
  private scale = 1;
  /** A point given in a bone's rest-oriented local frame. */
  point(bone: BoneName, x: number, y: number, z: number, out: Vector3): Vector3 {
    return out.set(x, y, z).multiplyScalar(this.scale).applyQuaternion(this.rot[bone]).add(this.pos[bone]);
  }
}

const THIGH = 0.42, SHIN = 0.41, UPPER = 0.285, FORE = 0.255;
export const LEG = THIGH + SHIN;
export const ARM = UPPER + FORE;
/** Ankle joint height with the sole flat on the ground. */
export const ANKLE_H = 0.08;

const X = new Vector3(), Y = new Vector3(), Z = new Vector3();
const u = new Vector3(), p = new Vector3(), mid = new Vector3(), d1 = new Vector3(), d2 = new Vector3(), tmp = new Vector3();
const m = { q: new Quaternion() };

/** Quaternion from an orthonormal basis (columns X, Y, Z). */
function fromBasis(x: Vector3, y: Vector3, z: Vector3, out: Quaternion): Quaternion {
  const tr = x.x + y.y + z.z;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return out.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s); }
  if (x.x > y.y && x.x > z.z) { const s = 2 * Math.sqrt(1 + x.x - y.y - z.z); return out.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s); }
  if (y.y > z.z) { const s = 2 * Math.sqrt(1 + y.y - x.x - z.z); return out.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s); }
  const s = 2 * Math.sqrt(1 + z.z - x.x - y.y); return out.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s);
}

/**
 * Builds a Pose from world-space goals: torso orientations, feet (IK) and hands (IK).
 * Knees bend towards `kneePole`, elbows towards `elbowPole`; limb lengths never change.
 */
export class PoseBuilder {
  readonly hipsPos = new Vector3(0, 0.95, 0);
  readonly hipsRot = new Quaternion();
  readonly chestRot = new Quaternion();
  readonly headRot = new Quaternion();
  readonly foot = { L: new Vector3(), R: new Vector3() };
  readonly footRot = { L: new Quaternion(), R: new Quaternion() };
  readonly kneePole = { L: new Vector3(), R: new Vector3() };
  readonly hand = { L: new Vector3(), R: new Vector3() };
  readonly elbowPole = { L: new Vector3(), R: new Vector3() };
  /** 0 = hand follows the forearm, positive = wrist extended (palm forward), radians. */
  readonly wrist = { L: 0, R: 0 };

  private readonly w = byName(() => new Quaternion());
  private readonly wp = byName(() => new Vector3());

  /** World position of a shoulder joint for the current torso (needed to aim hands in body space). */
  shoulder(side: Side, out: Vector3): Vector3 {
    this.torso();
    return out.copy(this.wp[`upperArm${side}`]);
  }

  private torso(): void {
    const { w, wp } = this;
    wp.hips.copy(this.hipsPos); w.hips.copy(this.hipsRot);
    w.spine.copy(this.hipsRot).slerp(this.chestRot, 0.5);
    w.chest.copy(this.chestRot);
    w.neck.copy(this.chestRot).slerp(this.headRot, 0.5);
    w.head.copy(this.headRot);
    const place = (n: BoneName, parent: BoneName) => wp[n].copy(OFFSETS[n]).applyQuaternion(w[parent]).add(wp[parent]);
    place('spine', 'hips'); place('chest', 'spine'); place('neck', 'chest'); place('head', 'neck');
    for (const s of ['L', 'R'] as const) {
      place(`clavicle${s}`, 'chest');
      // The shoulder girdle follows the hand: it lifts and protracts when the arm goes up or forward.
      const k = s === 'L' ? 1 : -1;
      tmp.copy(this.hand[s]).sub(wp[`clavicle${s}`]).applyQuaternion(m.q.copy(w.chest).invert());
      const lift = Math.max(0, Math.min(0.5, tmp.y * 0.75)), fwd = Math.max(-0.2, Math.min(0.35, tmp.z * 0.45));
      w[`clavicle${s}`].copy(w.chest).multiply(qa.setFromAxisAngle(Z.set(0, 0, 1), k * lift)).multiply(qb.setFromAxisAngle(Y.set(0, 1, 0), -k * fwd));
      place(`upperArm${s}`, `clavicle${s}`);
      place(`thigh${s}`, 'hips');
    }
  }

  private limb(a: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3): void {
    u.copy(target).sub(a);
    const dist = Math.max(Math.abs(l1 - l2) + 0.05, Math.min(l1 + l2 - 0.0015, u.length()));
    u.normalize();
    p.copy(pole).addScaledVector(u, -pole.dot(u));
    if (p.lengthSq() < 1e-8) p.set(u.y, -u.x, 0).addScaledVector(u, 0);
    p.normalize();
    const c = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    d1.copy(u).multiplyScalar(c).addScaledVector(p, s);
    mid.copy(a).addScaledVector(d1, l1);
    d2.copy(a).addScaledVector(u, dist).sub(mid).normalize();
  }

  build(out: Pose): Pose {
    this.torso();
    const { w, wp } = this;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      // Legs: rest direction is -y, the knee points to +z.
      this.limb(wp[`thigh${s}`], this.foot[s], THIGH, SHIN, this.kneePole[s]);
      X.crossVectors(tmp.copy(d1).negate(), p).normalize();
      for (const [bone, d] of [[`thigh${s}`, d1], [`shin${s}`, d2]] as const) {
        Y.copy(d).negate(); Z.crossVectors(X, Y).normalize(); fromBasis(X, Y, Z, w[bone]);
      }
      w[`foot${s}`].copy(this.footRot[s]); w[`toe${s}`].copy(this.footRot[s]);
      // Arms: rest direction is ±x, the elbow points to -z.
      this.limb(wp[`upperArm${s}`], this.hand[s], UPPER, FORE, this.elbowPole[s]);
      Y.crossVectors(p, d1).multiplyScalar(-k).normalize();
      for (const [bone, d] of [[`upperArm${s}`, d1], [`foreArm${s}`, d2]] as const) {
        X.copy(d).multiplyScalar(k); Z.crossVectors(X, Y).normalize(); fromBasis(X, Y, Z, w[bone]);
      }
      w[`hand${s}`].copy(w[`foreArm${s}`]).multiply(qa.setFromAxisAngle(Y.set(0, 1, 0), k * this.wrist[s]));
    }
    out.root[0] = this.hipsPos.x; out.root[1] = this.hipsPos.y; out.root[2] = this.hipsPos.z;
    for (const b of BONES) {
      qa.copy(w[b.name]);
      if (b.parent) qa.premultiply(qb.copy(w[b.parent]).invert());
      const o = out.rot[b.name]; o[0] = qa.x; o[1] = qa.y; o[2] = qa.z; o[3] = qa.w;
    }
    return out;
  }
}
