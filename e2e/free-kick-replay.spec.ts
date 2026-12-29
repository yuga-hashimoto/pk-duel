import {expect,test} from '@playwright/test';
import type {FreeKickDrill} from '../src/core/freeKickDrill';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
test('review the actual free kick at release, strike and verdict without counting a second shot',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>{window.__pk.controller.saveSettings({language:'en',tutorialDone:true});window.__pk.store.getState().set({screen:'solo'});});
  await page.getByRole('button',{name:/Free kick/}).click();
  const screen=page.locator('.free-kick-practice'),run=screen.getByRole('button',{name:'Run-up',exact:true});
  const review=screen.getByRole('button',{name:/Review/});
  await expect(review).toHaveCount(0);
  const freeze=()=>page.evaluate(()=>{
    const c=window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill;freeKickFrame:(real:number)=>void};
    const d=c.freeKickDrill,frame=c.freeKickFrame.bind(c);let started=false;
    c.freeKickFrame=(dt:number)=>{
      if(d.phase==='runup')started=true;
      if(d!==c.freeKickDrill||started&&(d.released||d.phase==='flight'||d.phase==='result')){c.freeKickFrame=frame;frame(dt);return;}
      if(d.phase!=='runup'||d.time<-.12)frame(d.phase==='runup'?Math.min(dt,Math.max(.012,-.12-d.time+.008)):dt);
    };
  });
  await screen.getByRole('button',{name:'High Left',exact:true}).click();
  await screen.getByRole('slider',{name:'Power'}).press('Home');for(let i=0;i<5;i++)await screen.getByRole('slider',{name:'Power'}).press('ArrowRight');
  await screen.getByRole('group',{name:'Bend'}).getByRole('button',{name:/Left/}).click();
  await freeze();await run.click();
  await page.waitForFunction(()=>{const d=(window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill;return d.phase==='runup'&&d.time>=-.12;});
  if(isMobile)await screen.getByRole('button',{name:'Shoot',exact:true}).tap();else await page.keyboard.press('Space');
  await expect(screen.locator('header')).toContainText('Goals 1/1',{timeout:35000});
  await expect(review).toBeVisible({timeout:2500});
  const snapshot=()=>page.evaluate(()=>{
    const p=window.__pk as unknown as PK,d=(p.controller as unknown as {freeKickDrill:FreeKickDrill}).freeKickDrill,g=p.store.getState();
    return {result:d.result,attempts:g.freeKickHud?.attempts,goals:g.freeKickHud?.goals,records:g.records,profile:p.club.getState().profile};
  });
  const before=await snapshot();
  await review.click();
  const playback=()=>page.evaluate(()=>{
    const c=window.__pk.controller as unknown as {freeKickDrill:FreeKickDrill;ball:FreeKickDrill['ball']};
    return {drawn:c.ball.pos,judged:c.freeKickDrill.ball.pos,time:c.freeKickDrill.time};
  });
  const input=screen.getByRole('button',{name:'Your input',exact:true}),strike=screen.getByRole('button',{name:'Strike',exact:true});
  await input.click();await expect(screen.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  const physical=await playback();await expect.poll(async()=>(await playback()).drawn.z).toBe(20);
  const slider=screen.locator('.replay-scrubber input');const inputMs=Number((await slider.getAttribute('aria-valuetext'))!.split(' ')[0]);
  await strike.click();const strikeMs=Number((await slider.getAttribute('aria-valuetext'))!.split(' ')[0]);expect(strikeMs).toBeGreaterThan(inputMs);
  await slider.press('Home');await expect(slider).toHaveAttribute('aria-valuetext','0 ms');
  const keyMoment=screen.locator('.fk-key-moment');await expect(keyMoment).toHaveAttribute('data-kind','verdict');await keyMoment.click();
  const momentMs=Number((await slider.getAttribute('aria-valuetext'))!.split(' ')[0]);
  await slider.press('End');const endMs=Number((await slider.getAttribute('aria-valuetext'))!.split(' ')[0]);expect(endMs).toBeGreaterThan(strikeMs);expect(momentMs).toBe(endMs);
  await expect.poll(async()=>(await playback()).drawn.z).toBeLessThan(0);
  await page.waitForTimeout(200);expect(await snapshot()).toEqual(before);
  expect(await playback()).toMatchObject({judged:physical.judged,time:physical.time});
  const fits=()=>screen.evaluate(el=>{const h=el.querySelector('header')!.getBoundingClientRect(),f=el.querySelector('footer')!.getBoundingClientRect();return h.bottom<f.top&&Array.from(el.querySelectorAll('button,input')).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5;});});
  expect(await fits()).toBe(true);await page.setViewportSize({width:640,height:360});expect(await fits()).toBe(true);await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await screen.locator('header .back').click();await expect(review).toBeVisible();expect(await snapshot()).toEqual(before);
  // An unattended attempt has a real recording but no accepted input to jump to.
  await run.click();await expect(screen.locator('header')).toContainText('/2',{timeout:35000});
  await review.click();await expect(input).toHaveCount(0);await expect(strike).toBeVisible();
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Reflect.deleteProperty(document,'hidden');document.dispatchEvent(new Event('visibilitychange'));});
  await expect(review).toBeVisible();await expect(screen.locator('header')).toContainText('/2');
  await screen.locator('header .back').click();await expect(screen).toHaveCount(0);
});
