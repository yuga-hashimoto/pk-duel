import {CapsuleGeometry,Group,Mesh,MeshStandardMaterial} from 'three';
import type {WallObstacle} from '../core/world';

/** Geometry and physical obstacles share the same dimensions and positions. */
export function createFreeKickWall(wall:readonly WallObstacle[]){
  const root=new Group();root.name='free-kick-wall';
  const material=new MeshStandardMaterial({color:'#dc5945',roughness:.85});
  const meshes=wall.map(o=>{
    const mesh=new Mesh(new CapsuleGeometry(o.radius,o.height-2*o.radius,6,12),material);
    mesh.position.set(o.x,o.height/2,o.z);mesh.castShadow=true;root.add(mesh);return mesh;
  });
  return {root,dispose:()=>{root.removeFromParent();for(const mesh of meshes)mesh.geometry.dispose();material.dispose();}};
}
