import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MotionMarks } from './motionMarks';

describe('motion signs without colour', () => {
  it('has a visible interruption in the gaze arrow but not the body arrow, with the same direction and extent', () => {
    const signs = new MotionMarks();
    for (const geometry of [signs.solid, signs.broken]) geometry.computeBoundingBox();
    expect(signs.broken.boundingBox!.max.z).toBeCloseTo(signs.solid.boundingBox!.max.z);
    expect(signs.broken.boundingBox!.min.z).toBeCloseTo(signs.solid.boundingBox!.min.z);
    const mesh = new Mesh(signs.solid, new MeshBasicMaterial());
    const intersects = (z: number) => new Raycaster(new Vector3(0, 1, z), new Vector3(0, -1, 0)).intersectObject(mesh).length > 0;
    expect(intersects(.33)).toBe(true);
    signs.apply(mesh, true);
    expect(intersects(.33)).toBe(false);
    expect(intersects(.21)).toBe(true);
    expect(intersects(.45)).toBe(true);
    expect(intersects(.60)).toBe(true);
    mesh.material.dispose(); signs.dispose();
  });
  it('reuses two geometries and restores the real cue when the same marker slot is reused', () => {
    const signs = new MotionMarks(), mesh = new Mesh(signs.solid, new MeshBasicMaterial());
    for (let i = 0; i < 20; i++) {
      const lie = i % 2 === 0;
      signs.apply(mesh, lie);
      expect(mesh.geometry).toBe(lie ? signs.broken : signs.solid);
      expect(mesh.material.color.getHexString()).toBe(lie ? 'ff5a4e' : 'c8ff2e');
    }
    mesh.material.dispose(); signs.dispose();
  });
});
