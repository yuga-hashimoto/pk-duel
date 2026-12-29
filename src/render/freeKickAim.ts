import {Group,Mesh,MeshBasicMaterial,RingGeometry} from 'three';
import type {Vec2} from '../core/types';

/** A setup-only reticle at the intended point on the goal plane. It is a
 * visual selection, not a collision body or flight prediction. */
export function createFreeKickAim(){
  const root=new Group();root.name='free-kick-aim';root.visible=false;
  const rim=new Mesh(new RingGeometry(.23,.37,32),new MeshBasicMaterial({color:0x111827,depthTest:false,depthWrite:false,transparent:true,opacity:.85,toneMapped:false}));
  const ring=new Mesh(new RingGeometry(.26,.34,32),new MeshBasicMaterial({color:0xc8ff64,depthTest:false,depthWrite:false,transparent:true,opacity:1,toneMapped:false}));
  rim.renderOrder=12;ring.renderOrder=13;root.add(rim,ring);
  return {root,setTarget:(target:Vec2|null)=>{
    root.visible=target!==null;if(target)root.position.set(target.x,target.y,0);
  },dispose:()=>{
    root.removeFromParent();for(const mesh of [rim,ring]){mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
