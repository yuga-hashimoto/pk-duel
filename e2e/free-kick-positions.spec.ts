import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
import type {useClub} from '../src/app/club';
import type {useGame} from '../src/app/store';
import type {GameView} from '../src/render/gameView';
interface PK{controller:GameController;club:typeof useClub;store:typeof useGame;view:GameView}
test('the 24m flank spots move the real ball, wall and shooter, lock during play, and retain only session scores',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  const snapshot=()=>page.evaluate(()=>{const p=window.__pk as unknown as PK;return {profile:p.club.getState().profile,settings:p.store.getState().settings,records:p.store.getState().records};});
  const before=await snapshot();await page.locator('.free-kick-entry').click();const screen=page.locator('.free-kick-practice');
  const positions=screen.locator('.fk-positions'),left=positions.getByRole('button',{name:/24 m Left/}),right=positions.getByRole('button',{name:/24 m Right/}),center=positions.getByRole('button',{name:/20 m Centre/});
  await expect(center).toBeVisible({timeout:2500});
  const state=()=>page.evaluate(()=>{
    const p=window.__pk as unknown as PK,c=p.controller as unknown as {freeKickDrill:FreeKickDrill;ball:FreeKickDrill['ball']},d=c.freeKickDrill;
    const walls=p.view.scene.getObjectByName('free-kick-wall');
    return {spot:d.ball.pos,shooter:d.shooterPose.root,wall:walls?.children.map(o=>({x:o.position.x,z:o.position.z})),phase:d.phase,result:d.result,screen:p.store.getState().screen,cam:p.view.camera.position.toArray(),projected:p.view.project(d.setup.spot.x,d.setup.spot.y,d.setup.spot.z,{x:0,y:0}),drawn:c.ball.pos};
  });
  await expect(center).toHaveAttribute('aria-pressed','true');
  expect((await state()).spot).toEqual({x:0,y:.11,z:20});
  await left.click();await expect(left).toHaveAttribute('aria-pressed','true');
  await expect(screen.locator('header')).toContainText('24 m');
  const l=await state();expect(l.spot.x).toBe(-6);expect(l.spot.z).toBeGreaterThan(23);expect(l.wall).toHaveLength(3);
  expect(l.shooter[0]).toBeLessThan(-3);
  for(const w of l.wall!)expect(Math.hypot(w.x-l.spot.x,w.z-l.spot.z)).toBeGreaterThanOrEqual(9.15-1e-6);
  await right.click();await expect(right).toHaveAttribute('aria-pressed','true');const r=await state();
  expect(r.spot.x).toBe(6);expect(r.spot.z).toEqual(l.spot.z);expect(r.shooter[0]).toBeGreaterThan(3);expect(r.wall).toHaveLength(3);
  expect(await screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&[...el.querySelectorAll('button,input')].every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+.5&&b.top>=0&&b.bottom<=innerHeight+.5;});})).toBe(true);
  // Time a real flank shot by freezing only the elapsed frame at the release window.
  await page.evaluate(()=>{const c=window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill;freeKickFrame:(dt:number)=>void},d=c.freeKickDrill,f=c.freeKickFrame.bind(c);let started=false;c.freeKickFrame=dt=>{if(d.phase==='runup')started=true;if(d!==c.freeKickDrill||started&&(d.released||d.phase==='flight'||d.phase==='result')){c.freeKickFrame=f;f(dt);return;}if(d.phase!=='runup'||d.time<-.12)f(d.phase==='runup'?Math.min(dt,Math.max(.012,-.12-d.time+.008)):dt);};});
  await screen.getByRole('button',{name:'Run-up',exact:true}).click();
  await page.waitForFunction(()=>{const d=(window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return d.phase==='runup'&&d.time>=-.12;});
  await expect(positions).toHaveCount(0);
  const live=await state();expect(live.spot.x).toBe(6);
  const region=await screen.evaluate(el=>({top:el.querySelector('header')!.getBoundingClientRect().bottom,bottom:el.querySelector('footer')!.getBoundingClientRect().top,width:innerWidth}));
  expect(live.projected.x).toBeGreaterThan(0);expect(live.projected.x).toBeLessThan(region.width);
  expect(live.projected.y).toBeGreaterThan(region.top);expect(live.projected.y).toBeLessThan(region.bottom);
  if(isMobile)await screen.getByRole('button',{name:'Shoot',exact:true}).tap();else await page.keyboard.press('Space');
  await expect(screen.locator('header')).toContainText('/1',{timeout:35000});expect((await state()).result?.timingMs).not.toBeNull();
  const review=screen.getByRole('button',{name:/Review/});await review.click();await expect(positions).toHaveCount(0);
  await screen.locator('.replay-scrubber input').press('Home');await expect.poll(async()=>(await state()).drawn.x).toBe(6);
  await screen.locator('header .back').click();await left.click();await expect(review).toHaveCount(0);
  await expect(screen.locator('header')).toContainText('/1');expect((await state()).spot.x).toBe(-6);
  await center.click();expect((await state()).spot).toEqual({x:0,y:.11,z:20});
  await screen.locator('header .back').click();expect(await snapshot()).toEqual(before);
  expect(await page.evaluate(()=>!!(window.__pk as unknown as PK).view.scene.getObjectByName('free-kick-wall'))).toBe(false);
});

test('all three spots keep the live ball above the controls on a short landscape screen',async({page})=>{
  await page.setViewportSize({width:640,height:360});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  await page.locator('.free-kick-entry').click();const screen=page.locator('.free-kick-practice');
  for(const name of ['20 m Centre','24 m Left','24 m Right']){
    await screen.locator('.fk-positions').getByRole('button',{name,exact:true}).click();
    await page.evaluate(()=>{const c=window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill;freeKickFrame:(dt:number)=>void},d=c.freeKickDrill,f=c.freeKickFrame.bind(c);c.freeKickFrame=dt=>{if(d!==c.freeKickDrill||d.phase==='ready'||d.time<-.12)f(dt);else if(d.phase!=='runup'){c.freeKickFrame=f;f(dt);}};});
    await screen.getByRole('button',{name:'Run-up',exact:true}).click();
    await page.waitForFunction(()=>{const d=(window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return d.phase==='runup'&&d.time>=-.12;});
    const bounds=await page.evaluate(()=>{
      const p=window.__pk as unknown as PK,d=(p.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;
      const ball=p.view.project(d.setup.spot.x,d.setup.spot.y,d.setup.spot.z,{x:0,y:0});
      const header=document.querySelector('.free-kick-practice header')!.getBoundingClientRect(),footer=document.querySelector('.free-kick-practice footer')!.getBoundingClientRect();
      return {ball,top:header.bottom,bottom:footer.top,width:innerWidth};
    });
    expect(bounds.ball.x).toBeGreaterThan(0);expect(bounds.ball.x).toBeLessThan(bounds.width);
    expect(bounds.ball.y).toBeGreaterThan(bounds.top);expect(bounds.ball.y).toBeLessThan(bounds.bottom);
    await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptFreeKickPractice());
    await expect(screen.locator('header')).toContainText('Goals 0/0');
  }
});
