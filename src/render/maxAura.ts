import { Group, Mesh, MeshBasicMaterial, RingGeometry, OctahedronGeometry } from 'three';
/** Presentation only: a restrained pair of metallic stadium rings and orbiting
 * diamond highlights. Static at low quality and on reduced-motion frames. */
export class MaxAura {
  readonly root=new Group();
  private readonly rim=new RingGeometry(.82,.86,64);
  private readonly inner=new RingGeometry(.57,.59,48);
  private readonly gem=new OctahedronGeometry(.035);
  private readonly gold=new MeshBasicMaterial({color:0xffd070,toneMapped:false});
  private readonly white=new MeshBasicMaterial({color:0xfff8de,toneMapped:false});
  private readonly pearl=new MeshBasicMaterial({color:0xb8dcff,toneMapped:false});
  private readonly stars=new Group();
  constructor(){
    this.root.visible=false;
    for(const [geometry,material,y] of [[this.rim,this.gold,.035],[this.inner,this.white,.04]] as const){
      const m=new Mesh(geometry,material);m.rotation.x=-Math.PI/2;m.position.y=y;this.root.add(m);
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI*2/12,r=.68+(i%3)*.085;
      const m=new Mesh(this.gem,i%3===0?this.pearl:i%3===1?this.gold:this.white);
      m.position.set(Math.cos(a)*r,.25+(i%6)*.30,Math.sin(a)*r);
      m.scale.set(1,1.8,1);this.stars.add(m);
    }
    this.root.add(this.stars);
  }
  show(on:boolean){this.root.visible=on;this.stars.rotation.y=0;}
  place(x:number,z:number){this.root.position.set(x,0,z);}
  update(dt:number){if(this.root.visible)this.stars.rotation.y+=dt*.38;}
  dispose(){for(const x of [this.rim,this.inner,this.gem,this.gold,this.white,this.pearl])x.dispose();}
}
