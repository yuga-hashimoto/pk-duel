import type { BoneName } from './types';

/**
 * Humanoid rig, 1.83 m. Rest pose: T-pose standing at the origin, facing +z, y up.
 * Facing +z the character's LEFT side is +x. Offsets are metres from the parent joint in the rest pose.
 * Identity local rotations everywhere = this rest pose.
 */
export interface BoneDef { name: BoneName; parent: BoneName | null; offset: readonly [number, number, number] }

export const HIP_HEIGHT = 0.95;
export const BODY_HEIGHT = 1.83;

const side = (s: 'L' | 'R'): BoneDef[] => {
  const k = s === 'L' ? 1 : -1;
  return [
    { name: `clavicle${s}`, parent: 'chest', offset: [0.03 * k, 0.21, 0] },
    { name: `upperArm${s}`, parent: `clavicle${s}`, offset: [0.155 * k, 0, 0] },
    { name: `foreArm${s}`, parent: `upperArm${s}`, offset: [0.285 * k, 0, 0] },
    { name: `hand${s}`, parent: `foreArm${s}`, offset: [0.255 * k, 0, 0] },
    { name: `thigh${s}`, parent: 'hips', offset: [0.095 * k, -0.04, 0] },
    { name: `shin${s}`, parent: `thigh${s}`, offset: [0, -0.42, 0] },
    { name: `foot${s}`, parent: `shin${s}`, offset: [0, -0.41, 0] },
    { name: `toe${s}`, parent: `foot${s}`, offset: [0, -0.055, 0.14] },
  ];
};

/** Parents always precede children. */
export const BONES: readonly BoneDef[] = [
  { name: 'hips', parent: null, offset: [0, 0, 0] },
  { name: 'spine', parent: 'hips', offset: [0, 0.1, 0] },
  { name: 'chest', parent: 'spine', offset: [0, 0.16, 0] },
  { name: 'neck', parent: 'chest', offset: [0, 0.27, -0.01] },
  { name: 'head', parent: 'neck', offset: [0, 0.1, 0.015] },
  ...side('L'),
  ...side('R'),
];
