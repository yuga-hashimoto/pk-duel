import { Quaternion, Vector3 } from 'three';
import { ANKLE_H, copyPose, createPose, Fk, LEG, PoseBuilder, type Side } from '../pose';
import type { Pose } from '../types';

/* The gestures of the six stamps: wave, "come on", fists pumping, hands to the head, applause, chin in hand.
   Laid over a finished pose, so the simulation never hears of them: the feet stay, everything above stands up and acts. */

const SIDES = ['L', 'R'] as const, AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0), AZ = new Vector3(0, 0, 1);
const STAND = 0.92;
const fk = new Fk(), b = new PoseBuilder(), flat = createPose(), up = new Vector3(), fwd = new Vector3(), sh = new Vector3(), off = new Vector3(), tmp = new Vector3(), q = new Quaternion(), yaw = new Quaternion();

/** On their feet: somebody lying after a dive cannot wave. */
export const canGesture = (p: Pose): boolean => up.set(0, 1, 0).applyQuaternion(q.fromArray(p.rot.hips)).y > 0.85 && p.root[1] / p.scale > 0.6;

/** A hand and its elbow, seen from the shoulder. `out` is away from the body on either side. */
function arm(side: Side, out: number, y: number, z: number, elbowOut = 1, elbowY = -0.6, elbowZ = -0.4): void {
  const k = side === 'L' ? 1 : -1;
  off.set(k * out, y, z).applyQuaternion(b.chestRot);
  b.elbowPole[side].set(k * elbowOut, elbowY, elbowZ).applyQuaternion(b.chestRot).normalize();
  // The shoulder follows the hand a little, so the second try is the right one.
  b.hand[side].copy(b.shoulder(side, sh)).add(off); b.hand[side].copy(b.shoulder(side, sh)).add(off); b.wrist[side] = 0;
}
const turn = (who: Quaternion, axis: Vector3, angle: number) => who.multiply(q.setFromAxisAngle(axis, angle));

function act(i: number, t: number): void {
  const beat = (speed: number) => Math.abs(Math.sin(t * speed));
  switch (i) {
    case 0: { // wave
      const s = Math.sin(t * 11);
      turn(b.headRot, AZ, 0.08 * s); arm('R', 0.2 + 0.15 * s, 0.34, 0.1, 1, -1, 0); arm('L', 0.07, -0.52, 0.02);
      break;
    }
    case 1: { // come on
      const s = beat(5);
      turn(b.headRot, AX, -0.2); turn(b.chestRot, AX, -0.08);
      arm('R', 0.02, -0.1 + 0.18 * s, 0.46 - 0.2 * s, 0.4, -1, 0); arm('L', 0.05, -0.37, 0.02, 1, 0, -0.5);
      break;
    }
    case 2: { // fists pumping
      const s = beat(7);
      b.hipsPos.y -= 0.09 * (1 - s); turn(b.chestRot, AX, -0.14); turn(b.headRot, AX, -0.3);
      turn(b.chestRot, AY, 0.18 * s); // the right fist goes up, the left one is pulled in
      arm('R', 0.2, -0.04 + 0.26 * s, 0.2, 0.7, -1, 0.1); arm('L', 0.14, -0.2 + 0.08 * s, 0.22, 1, -0.5, -0.8);
      break;
    }
    case 3: { // hands to the head
      turn(b.chestRot, AX, -0.12); turn(b.chestRot, AZ, 0.09 * Math.sin(t * 9)); turn(b.headRot, AY, 0.25 * Math.sin(t * 9));
      for (const side of SIDES) arm(side, 0.04, 0.17, 0.02, 1, -0.5, 0.35); // wrists beside the ears: the fingers reach in from there
      break;
    }
    case 4: { // applause
      const s = beat(10);
      turn(b.headRot, AX, -0.06 + 0.1 * s);
      for (const side of SIDES) arm(side, -0.16 + 0.11 * s, 0.05, 0.36, 1, -0.6, 0);
      break;
    }
    default: { // chin in hand
      const s = Math.sin(t * 7); // strokes the chin and puts the head on one side, then the other
      turn(b.chestRot, AZ, 0.05 * Math.sin(t * 3.5)); turn(b.headRot, AZ, 0.2 + 0.08 * s); turn(b.headRot, AX, 0.08 * s);
      arm('R', -0.17, 0.08 + 0.035 * s, 0.18, 0.3, -1, 0.2); arm('L', -0.24, -0.24, 0.19, 1, -0.6, 0);
    }
  }
}

/** The stamp `i`, `t` seconds in, performed by whoever stands like `base`. */
export function reactionPose(i: number, t: number, base: Pose, out: Pose): Pose {
  const s = base.scale;
  copyPose(base, flat); flat.scale = 1; flat.root = [0, base.root[1] / s, 0]; fk.update(flat);
  fwd.set(0, 0, 1).applyQuaternion(fk.rot.hips); yaw.setFromAxisAngle(AY, Math.atan2(fwd.x, fwd.z)); fwd.set(0, 0, 1).applyQuaternion(yaw);
  b.hipsRot.copy(yaw); b.chestRot.copy(yaw); b.headRot.copy(yaw); b.hipsPos.set(0, STAND, 0);
  for (const side of SIDES) {
    const foot = b.foot[side].copy(fk.pos[`foot${side}`]); foot.y = Math.max(ANKLE_H, foot.y);
    b.footRot[side].copy(fk.rot[`foot${side}`]);
    // The knee keeps pointing the way it did, so the legs look as they were.
    b.kneePole[side].copy(fk.pos[`thigh${side}`]).add(foot).multiplyScalar(-0.5).add(fk.pos[`shin${side}`]).addScaledVector(fwd, 0.08).normalize();
    // Standing up must not lift the boots off the grass.
    tmp.set(side === 'L' ? 0.095 : -0.095, -0.04, 0).applyQuaternion(yaw);
    const far = Math.hypot(tmp.x - foot.x, tmp.z - foot.z);
    b.hipsPos.y = Math.min(b.hipsPos.y, foot.y + Math.sqrt(Math.max(0, (LEG - 0.004) ** 2 - far * far)) - tmp.y);
  }
  act(i, t);
  b.build(out);
  out.scale = s; out.root = [base.root[0] + out.root[0] * s, out.root[1] * s, base.root[2] + out.root[2] * s];
  return out;
}
