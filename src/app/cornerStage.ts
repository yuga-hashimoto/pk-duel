import {Mesh,MeshLambertMaterial,PlaneGeometry} from 'three';
import {CORNER_KICK_AT,CornerTaker,cornerSpot,type CornerSide} from '../core/cornerTaker';
import type {HeaderDrill} from '../core/headerDrill';
import {clamp,lerp,smooth} from '../core/mathx';
import type {Vec3} from '../core/types';
import {blobShadow,SHADOW_Y} from '../render/ballMesh';
import {fit,mixShot,type Shot} from '../render/cameras';
import {Character,type CharacterSpec} from '../render/character';
import type {GameView} from '../render/gameView';

/** Broadcast view of a corner, a function of drill time so a recording is filmed the same way.
 * It opens behind the flag, then follows the ball into the box; reduced motion only cuts. */
export function cornerShot(side:CornerSide,time:number,flight:number,ball:Vec3,aspect:number,reduced:boolean):Shot{
  const s=cornerSpot(side),k=(time-CORNER_KICK_AT)/flight;
  // A phone held upright has its controls over the lower third, so the resting frame tilts down to lift the corner above them.
  const open:Shot={pos:{x:s.x+side*7.2,y:4.2,z:s.z+2.8},look:{x:s.x-side*6,y:lerp(-.5,-3.1,clamp((1-aspect)*2,0,1)),z:s.z-.1},fov:fit(42,54,aspect)};
  const box:Shot={pos:{x:-side*4.5,y:3.3,z:17.4},look:{x:0,y:1.45,z:5.4},fov:fit(36,54,aspect)};
  if(reduced)return k<.4?open:{pos:{x:-side*10,y:4.5,z:19},look:{x:side*3.5,y:1.5,z:5.5},fov:fit(38,60,aspect)};
  if(k<=0)return open;
  // The camera stays behind the ball while it climbs, then swings round to the goal and settles on the box.
  const move=smooth(.25,.82,k),track=smooth(.5,.86,k),swing=mixShot(open,box,move);
  const look={x:lerp(ball.x,box.look.x,track),y:lerp(ball.y*.8,box.look.y,track),z:lerp(ball.z,box.look.z,track)},ease=smooth(0,.2,k);
  // It also rises at mid-flight, so the pitch stays in view under a high ball.
  return {...swing,pos:{...swing.pos,y:swing.pos.y+3.2*Math.sin(Math.PI*move)},look:{x:lerp(open.look.x,look.x,ease),y:lerp(open.look.y,look.y,ease),z:lerp(open.look.z,look.z,ease)}};
}

/** The third person on the pitch and the camera state of a corner session. */
export class CornerStage{
  private readonly man:Character;private readonly shadow=blobShadow(.42,.5);private taker:CornerTaker|null=null;private key='';
  /** The camera stands behind the side boards, where there is otherwise no ground. */
  private readonly apron=[-1,1].map(q=>{const m=new Mesh(new PlaneGeometry(9,60),new MeshLambertMaterial({color:'#1b2b1f'}));m.rotation.x=-Math.PI/2;m.position.set(q*42,-.002,16);return m;});
  constructor(private readonly view:GameView,spec:CharacterSpec){this.man=new Character(spec,view.q.detail);view.scene.add(this.man.root,this.shadow,...this.apron);}
  /** Poses the taker for this drill time and returns the camera for it. */
  shot(d:HeaderDrill,time:number,ball:Vec3,dt:number,reduced:boolean):Shot{
    const f=d.serveFeed,side=f.side,swing=f.corner!.swing,v=d.launchVelocity,key=`${side}${swing}${f.arrival}`;
    if(key!==this.key){this.key=key;this.taker=new CornerTaker(side,swing,v);}
    const pose=this.taker!.poseAt(time);this.man.apply(pose);this.man.swing(dt);
    this.shadow.position.set(pose.root[0],SHADOW_Y,pose.root[2]);
    return cornerShot(side,time,d.arrivalAt-d.kickAt,ball,this.view.aspect,reduced);
  }
  dispose():void{for(const m of this.apron){m.removeFromParent();m.geometry.dispose();m.material.dispose();}this.man.dispose();this.shadow.removeFromParent();this.shadow.geometry.dispose();(this.shadow.material as {dispose():void}).dispose();}
}
