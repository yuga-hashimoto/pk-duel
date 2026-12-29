import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
import type {GameView} from '../src/render/gameView';
import type {useGame} from '../src/app/store';
interface PK{controller:GameController;view:GameView;store:typeof useGame}
interface Clock{freeKickDrill:FreeKickDrill;freeKickFrame(n:number):void;testFrame(n:number):void}
test('free kick setup marks the selected goal location, never predicts the kick, and removes the marker from replay and other modes',async({page,isMobile},testInfo)=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  await page.locator('.free-kick-entry').click();
  const screen=page.locator('.free-kick-practice'),positions=screen.locator('.fk-positions'),target=screen.locator('.fk-target');
  const marker=()=>page.evaluate(()=>{
    const {view}=window.__pk as unknown as PK;
    const m=view.scene.getObjectByName('free-kick-aim');
    if(!m)return null;
    const p=m.position,projected=view.project(p.x,p.y,p.z,{x:0,y:0});
    const edges=[[-.37,0],[.37,0],[0,-.37],[0,.37]].map(([x,y])=>view.project(p.x+x!,p.y+y!,p.z,{x:0,y:0}));
    const h=document.querySelector('.free-kick-practice header')?.getBoundingClientRect(),f=document.querySelector('.free-kick-practice footer')?.getBoundingClientRect();
    return {visible:m.visible,xyz:p.toArray(),projected,edges,region:{top:h?.bottom??0,bottom:f?.top??innerHeight,width:innerWidth},count:view.scene.children.filter(o=>o.name==='free-kick-aim').length};
  });
  const check=async(x:number,y:number)=>{
    await expect.poll(async()=>{const m=await marker();return m?.visible?m.xyz:null;}).toEqual([x,y,0]);
    await expect.poll(async()=>{const m=await marker();return !!m&&m.count===1&&m.edges.every(p=>p.x>1&&p.x<m.region.width-1&&p.y>m.region.top+1&&p.y<m.region.bottom-1);}).toBe(true).catch(async error=>{console.log('marker projection',await marker());await page.screenshot({path:testInfo.outputPath('aim-clipped.png')});throw error;});
  };
  await check(3.05,2.05);
  for(const pos of ['20 m Centre','24 m Left','24 m Right']){
    await positions.getByRole('button',{name:pos,exact:true}).click();
    for(const [height,y] of [['High',2.05],['Low',.55]] as const){
      for(const [side,x] of [['Left',-3.05],['Centre',0],['Right',3.05]] as const){
        await target.getByRole('button',{name:height+' '+side,exact:true}).click();
        await check(x,y);
      }
    }
  }
  await target.getByRole('button',{name:'High Right',exact:true}).click();
  await screen.locator('.fk-curve button').last().click();await check(3.05,2.05);
  await page.screenshot({path:testInfo.outputPath('fk-aim.png')});
  await page.setViewportSize({width:640,height:360});
  for(const pos of ['20 m Centre','24 m Left','24 m Right']){
    await positions.getByRole('button',{name:pos,exact:true}).click();
    for(const [height,y] of [['High',2.05],['Low',.55]] as const){
      for(const [side,x] of [['Left',-3.05],['Centre',0],['Right',3.05]] as const){
        await target.getByRole('button',{name:height+' '+side,exact:true}).click();await check(x,y);
      }
    }
  }
  await target.getByRole('button',{name:'High Right',exact:true}).click();await check(3.05,2.05);await page.screenshot({path:testInfo.outputPath('fk-landscape.png')});
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as Clock;c.testFrame=c.freeKickFrame.bind(c);c.freeKickFrame=()=>{};});
  const step=(n:number)=>page.evaluate(n=>(window.__pk.controller as unknown as Clock).testFrame(n),n);
  await screen.getByRole('button',{name:'Run-up',exact:true}).click();await step(.2);expect((await marker())?.visible).toBe(false);
  await step(7);await expect(screen.locator('header')).toContainText('/1');
  await step(0);await expect.poll(async()=>(await marker())?.visible).toBe(true);
  await screen.locator('.fk-review-button').click();await step(.1);expect((await marker())?.visible).toBe(false);
  await screen.locator('.fk-replay-stop').click();await step(0);await check(3.05,2.05);
  await screen.locator('.fk-mode-button').click();await step(0);await check(3.05,2.05);
  await screen.getByRole('button',{name:'Run-up',exact:true}).click();await step(7);
  await expect(screen.locator('header')).toContainText('/1');expect((await marker())?.visible).toBe(false);
  await screen.locator('.fk-ready-actions .big').click();await step(0);await check(3.05,2.05);
  await screen.locator('header .back').click();expect(await marker()).toBeNull();
  // Restore automatic frames before reopening the practice screen, so the
  // Japanese layout is checked against its native camera, not the demo camera.
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as Clock;c.freeKickFrame=c.testFrame;window.__pk.controller.saveSettings({language:'ja'});});
  await page.setViewportSize({width:320,height:568});await page.locator('.free-kick-entry').click();
  await expect(screen.locator('header h2')).toContainText('フリーキック');await check(3.05,2.05);
  for(const [i,y] of [[0,2.05],[3,.55]] as const){for(const [j,x] of [[0,-3.05],[1,0],[2,3.05]] as const){await target.getByRole('button').nth(i+j).click();await check(x,y);}}
  await target.getByRole('button').nth(2).click();await check(3.05,2.05);await page.screenshot({path:testInfo.outputPath('fk-ja.png')});
  await screen.locator('header .back').click();expect(await marker()).toBeNull();
});
