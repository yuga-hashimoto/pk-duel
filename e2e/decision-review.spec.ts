import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim,Input} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {
  controller:Pick<GameController,'saveSettings'> & {sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skipped:boolean):void};
  store:typeof useGame;
}

test('practice replay jumps to the actual opponent decision and then the player input',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({tutorialDone:true,language:'ja'}));
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:'反復練習'}).click();
  if(!isMobile)await page.locator('.panel').getByRole('button',{name:'シューター',exact:true}).click();
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  const timing=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;let fakeSent=false;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.o.human==='shooter'&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      if(s.o.human==='keeper'&&s.phase==='runup'&&s.t>=-1&&!fakeSent){input.feint=1;fakeSent=true;}
      if(s.o.human==='keeper'&&s.phase==='runup'&&s.t>-.15)input.dive={x:2.7,y:1};
      s.step(input);c.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    const decision=s.result.decisions.find(d=>d.by!==s.o.human);
    const own=s.o.human==='keeper'?s.result.keeperCommitAt:s.result.shooterLockedAt;
    if(!decision||own===null)throw Error('Missing actual decision or input');
    c.onResult();c.afterResult(false);
    return {opponent:Math.round(decision.lockedAt*1000)+'ms',own:Math.round(own*1000)+'ms',records:store.getState().records.length,observed:Number.isFinite(decision.newestObservation)?decision.newestObservation:null,firstFeint:s.result.keeperFeints?.firstAt??null,feints:s.result.keeperFeints?.count??0};
  });
  expect(timing.records).toBe(0);
  await page.locator('.drill-controls button').filter({hasText:'見返す'}).click();
  await page.locator('.decision-toggle').click();
  const clock=()=>page.evaluate(()=>{const h=(window.__pk as unknown as Pk).store.getState().hud;return {at:h.reviewInfo?.time,paused:h.reviewPaused};});
  await expect.poll(clock).toEqual({at:timing.opponent,paused:true});
  const body=page.locator('.decision-body');
  await expect(body).toContainText('相手の決定');
  await expect(body).toContainText('自分の操作');
  expect(await body.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  // In a short viewport scroll the panel above the controls, or intentionally layer its minimum-size fallback.
  expect(await body.evaluate(el=>{const c=document.querySelector('.drill-controls')?.getBoundingClientRect(),b=el.getBoundingClientRect();return !!c&&(c.top-b.top-8<120||b.bottom<=c.top-2);})).toBe(true);
  expect(timing.observed).not.toBeNull();
  const observed=body.locator('.decision-observed');
  await expect(observed).toBeEnabled();await observed.click();
  await expect.poll(clock).toEqual({at:Math.round(timing.observed!*1000)+'ms',paused:true});
  await body.locator('.decision-jumps button').nth(1).click();
  await expect.poll(clock).toEqual({at:timing.own,paused:true});
  if(isMobile){
    expect(timing.feints).toBe(1);expect(timing.firstFeint).not.toBeNull();
    const fake=body.locator('.decision-feint');
    await expect(fake).toBeEnabled();await fake.click();
    await expect.poll(clock).toEqual({at:Math.round(timing.firstFeint!*1000)+'ms',paused:true});
    await body.locator('.decision-jumps button').nth(1).click();
    await expect.poll(clock).toEqual({at:timing.own,paused:true});
  }else await expect(body.locator('.decision-feint')).toHaveCount(0);
  await page.locator('.decision-toggle').click();
  await expect(body).toHaveCount(0);

  const angle=page.locator('.drill-controls button').filter({hasText:/^視点/});
  await expect(angle).toContainText('キック');
  await angle.click();await expect(angle).toContainText('ゴールキーパー');
  await angle.click();await expect(angle).toContainText('ゴール裏');
  await angle.click();await expect(angle).toContainText('全体');
  await expect.poll(clock).toEqual({at:timing.own,paused:true});
  await expect.poll(()=>page.evaluate(()=>{
    const {view}=window.__pk as unknown as {view:{camera:{position:{x:number}};project(x:number,y:number,z:number,out:{x:number;y:number}):{x:number;y:number}}};
    const stage=document.getElementById('stage')!,w=stage.clientWidth,h=stage.clientHeight;
    const points=[[-3.72,0,0],[3.72,2.5,0],[0,.11,11],[0,1.9,17]];
    const inside=points.every(p=>{const v=view.project(p[0]!,p[1]!,p[2]!,{x:0,y:0});return v.x>=0&&v.x<=w&&v.y>=0&&v.y<=h;});
    return Math.abs(view.camera.position.x)>15&&inside;
  })).toBe(true);

  const timeline=()=>page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().hud.reviewTimeline!);
  const scrub=page.locator('.replay-scrubber'),slider=scrub.locator('input');
  const bounds=await timeline();
  expect(bounds.start).toBeLessThan(bounds.end);
  expect(await scrub.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await slider.press('Home');
  await expect.poll(async()=> (await timeline()).current).toBe(bounds.start);
  await expect(scrub.getByRole('button',{name:'−50 ms'})).toBeDisabled();
  await scrub.getByRole('button',{name:'+50 ms'}).click();
  await expect.poll(async()=>Math.round(((await timeline()).current-bounds.start)*1000)).toBe(50);
  await slider.press('End');
  await expect.poll(async()=> (await timeline()).current).toBe(bounds.end);
  await expect(scrub.getByRole('button',{name:'+50 ms'})).toBeDisabled();
  await page.locator('.drill-controls').getByRole('button',{name:'再生',exact:true}).click();
  await expect.poll(async()=> (await timeline()).current).toBeLessThan(bounds.end);
  await page.locator('.drill-controls button').filter({hasText:'同じ条件で再挑戦'}).click();
  await expect(page.locator('.decision-review')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(0);
});
