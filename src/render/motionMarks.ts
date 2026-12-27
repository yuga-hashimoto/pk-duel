import { BoxGeometry, ConeGeometry, Mesh, MeshBasicMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TRUE_MARK = '#c8ff2e', LIE_MARK = '#ff5a4e';

/** The same pointing direction and size, with a large break in the deceptive gaze arrow. */
function arrow(broken: boolean): BufferGeometry {
  const shaft = (length: number, z: number) => new BoxGeometry(.05, .05, length).translate(0, 0, z);
  const tip = new ConeGeometry(.1, .24, 4); tip.rotateX(Math.PI / 2); tip.translate(0, 0, .6);
  const parts = broken ? [shaft(.07, .215), shaft(.07, .445), tip] : [shaft(.3, .33), tip];
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

/** One pair per scene; markers switch between them without creating geometry per frame. */
export class MotionMarks {
  readonly solid = arrow(false);
  readonly broken = arrow(true);
  create(): Mesh<BufferGeometry, MeshBasicMaterial> {
    return new Mesh(this.solid, new MeshBasicMaterial({ color: TRUE_MARK, transparent: true, opacity: .95, depthTest: false, toneMapped: false }));
  }
  apply(mesh: Mesh<BufferGeometry, MeshBasicMaterial>, lie: boolean): void {
    mesh.geometry = lie ? this.broken : this.solid;
    mesh.material.color.set(lie ? LIE_MARK : TRUE_MARK);
  }
  dispose(): void { this.solid.dispose(); this.broken.dispose(); }
}
