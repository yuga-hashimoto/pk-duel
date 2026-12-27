import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useClub} from '../src/app/club';
import {cpuPool} from '../src/core/cpu';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'startMatch'|'saveSettings'|'quit'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame;club:typeof useClub}

test('actual CPU keeper commitment phases survive reload and show an independent read report with a drill',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'});
    c.startMatch({mode:'keeper',difficulty:'pro',opponent:'aoi',soloLength:3});
  });
  const finish=(timing:'before'|'after'|'none')=>page.evaluate(timing=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;let fakeSent=false;
    for(let i=0;i<1600&&!s.result;i++){
      const dive=!s.keeper.dive&&((timing==='before'&&s.phase==='runup'&&s.t>=-.2)||(timing==='after'&&s.phase==='flight'))?{x:2.5,y:1}:null;
      const fake=timing==='before'&&s.phase==='runup'&&s.t>=-1&&!fakeSent;
      if(fake)fakeSent=true;
      s.step({start:true,look:0,feint:fake?1:0,shot:null,dive,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.advance();
    const r=store.getState().records.at(-1)!;
    const side=(x:number)=>Math.abs(x)<.9?0:x>0?-1:1;
    return {phase:r.keeperBeforeContact,correct:!!r.keeperTarget&&side(r.keeperTarget.x)===side(r.target.x)};
  },timing);
  const first=await finish('before');
  expect(first.phase).toBe(true);
  expect((await finish('after')).phase).toBe(false);
  expect((await finish('none')).phase).toBeNull();
  await expect(page.locator('.res-foot')).toBeVisible();
  // Confirm the real IndexedDB writes before reloading, not only the in-memory store.
  await expect.poll(()=>page.evaluate(()=>new Promise<number>((resolve,reject)=>{
    const request=indexedDB.open('pk-duel');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,q=db.transaction('kicks').objectStore('kicks').count();q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>{db.close();reject(q.error)}};
  }))).toBe(3);
  await page.reload();await page.waitForSelector('.title');
  await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().set({screen:'stats'}));
  await page.locator('.tabs').getByRole('button',{name:'Goalkeeper',exact:true}).click();
  const fakeForm=page.locator('.keeper-feint-form');
  await expect(fakeForm.locator('[data-feint-used]')).toHaveText('1/3');
  const detected=await page.evaluate(()=>{
    const r=(window.__pk as unknown as Pk).store.getState().records[0]!;
    const strategy=r.decisions.find(d=>d.by==='shooter')?.strategy;
    return {count:r.keeperFeints?.count,strategy:strategy==='baited'||strategy==='punish'||strategy==='plan'?strategy:'unknown'};
  });
  expect(detected.count).toBe(1);
  await expect(fakeForm.locator(`[data-feint-strategy="${detected.strategy}"] dd`)).toHaveText('1/1');
  expect(await fakeForm.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const report=page.locator('.keeper-read-form');
  await expect(report.locator('[data-read-rate]')).toHaveText(first.correct?'33%':'0%');
  await expect(report.locator('[data-read-count="correct"] dd')).toHaveText(first.correct?'1/3':'0/3');
  await expect(report.locator('[data-read-count="wrong"] dd')).toHaveText(first.correct?'0/3':'1/3');
  await expect(report.locator('[data-read-count="late"] dd')).toHaveText('1/3');
  await expect(report.locator('[data-read-count="noCommit"] dd')).toHaveText('1/3');
  expect(await report.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await report.locator('.read-form-drill').click();
  const rival=await page.evaluate(()=>{const {controller:c,club}=window.__pk as unknown as Pk;return {id:c.sim.o.shooter.id,squad:club.getState().profile.squad};});
  expect(cpuPool('taker','pro',rival.squad)).toContain(rival.id);
  await expect(page.locator('.practice-progress')).toContainText('Correct reads 0/0');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(3);
  await page.locator('.pause').click();
  await expect(page.locator('.veil .stats-return')).toBeVisible();
  await page.locator('.veil .stats-return').click();
  await expect(page.locator('.tabs').getByRole('button',{name:'Goalkeeper',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(report).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(3);
  await page.locator('.keeper-feint-form .bait-form-drill').click();
  const baitRival=await page.evaluate(()=>{const {controller:c,club}=window.__pk as unknown as Pk;return {id:c.sim.o.shooter.id,squad:club.getState().profile.squad};});
  expect(cpuPool('taker','pro',baitRival.squad)).toContain(baitRival.id);
  await expect(page.locator('.practice-progress')).toContainText('Reacted to the feint 0/0');
  const bait=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;let sent=false;
    for(let i=0;i<1600&&!s.result;i++){
      const feint=s.phase==='runup'&&s.t>=-1.25&&!sent?1:0;if(feint)sent=true;
      s.step({start:true,look:0,feint,shot:null,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    const success=s.result.decisions.some(d=>d.by==='shooter'&&d.strategy==='baited')&&(s.result.keeperFeints?.count??0)>0;
    // Deliberately use the opposite scoring outcome: the drill must count the real CPU decision.
    s.result.outcome=success?'goal':'saved';c.onResult();
    const g=store.getState();
    return {success,progress:g.hud.practice,recordCount:g.records.length,bait:s.o.cfg.bait,feints:s.result.keeperFeints?.count};
  });
  expect(bait.bait).toBe(5);expect(bait.feints).toBe(1);
  expect(bait.progress?.attempts).toBe(1);
  expect(bait.progress?.successes).toBe(Number(bait.success));
  expect(bait.recordCount).toBe(3);
});
