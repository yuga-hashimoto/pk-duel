import {expect,it,vi} from 'vitest';
import {Scene} from 'three';
import {FREE_KICK_DEFAULT,FREE_KICK_POSITIONS,freeKickAimTarget,freeKickLaunch} from '../core/freeKickDrill';
import {createFreeKickAim} from './freeKickAim';

it('uses the nominal goal aim for every position, height, lane, power and ball technique, without claiming the mishit trajectory',()=>{
  const marker=createFreeKickAim(),scene=new Scene();scene.add(marker.root);
  expect(marker.root.visible).toBe(false);
  for(const setup of Object.values(FREE_KICK_POSITIONS))for(const lane of [-1,0,1] as const)for(const height of ['low','high'] as const)for(const curve of [-1,0,1,'knuckle'] as const)for(const power of [0,.55,1]){
    const options={lane,height,curve,power},aim=freeKickAimTarget(options);
    marker.setTarget(aim);expect(marker.root.position.toArray()).toEqual([aim.x,aim.y,0]);expect(marker.root.visible).toBe(true);
    expect(freeKickLaunch(options,-.1,setup).target).toEqual(aim);expect(freeKickLaunch(options,null,setup).target).not.toEqual(aim);
  }
  marker.setTarget(freeKickAimTarget(FREE_KICK_DEFAULT));marker.setTarget(null);expect(marker.root.visible).toBe(false);
  const dispose=marker.root.children.flatMap(o=>{
    const mesh=o as import('three').Mesh<import('three').BufferGeometry,import('three').MeshBasicMaterial>;
    return [vi.spyOn(mesh.geometry,'dispose'),vi.spyOn(mesh.material,'dispose')];
  });
  marker.dispose();expect(scene.getObjectByName('free-kick-aim')).toBeUndefined();for(const spy of dispose)expect(spy).toHaveBeenCalledOnce();
});
