import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useClub} from '../src/app/club';
import {cpuPool} from '../src/core/cpu';
import type {useGame} from '../src/app/store';
import type {ReleaseGrade} from '../src/core/releaseReport';
interface Pk {controller:Pick<GameController,'startMatch'|'saveSettings'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame;club:typeof useClub}

test('actual accepted release timing is recorded independently of goals and can be trained after reload',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'legend'});
    c.startMatch({mode:'shooter',difficulty:'legend',opponent:'brandt',soloLength:5});
  });
  const finish=(kind:ReleaseGrade)=>page.evaluate(kind=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    const threshold=kind==='early'?-.55:kind==='within'?-.15:-.025;
    for(let i=0;i<1600&&!s.result;i++){
      const shot=kind!=='none'&&s.armed&&s.t>=threshold?{technique:'inside' as const,aim:{x:2,y:1},power:.8,curl:0}:null;
      s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
    }
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.advance();
    const r=store.getState().records.at(-1)!;
    return {grade:r.releaseGrade,goal:r.outcome==='goal'};
  },kind);
  const results=[];
  for(const k of ['early','within','late','none','within'] as const){
    const r=await finish(k);expect(r.grade).toBe(k);results.push(r);
  }
  await expect(page.locator('.res-foot')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>new Promise<number>((resolve,reject)=>{
    const request=indexedDB.open('pk-duel');request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,q=db.transaction('kicks').objectStore('kicks').count();q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>{db.close();reject(q.error)}};
  }))).toBe(5);
  await page.reload();await page.waitForSelector('.title');
  await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().set({screen:'stats'}));
  const report=page.locator('.shooter-release-form');
  await expect(report.locator('[data-release-rate]')).toHaveText('40%');
  for(const k of ['early','within','late','none'] as const){
    const matching=results.filter(r=>r.grade===k),row=report.locator(`[data-release-count="${k}"]`);
    await expect(row.locator('dd')).toHaveText(`${matching.length}/5`);
    await expect(row.locator('small')).toHaveText(`Goals ${matching.filter(r=>r.goal).length}/${matching.length}`);
  }
  expect(await report.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await report.locator('.release-form-drill').click();
  const rival=await page.evaluate(()=>{const {controller:c,club}=window.__pk as unknown as Pk;return {id:c.sim.o.keeper.id,squad:club.getState().profile.squad};});
  expect(cpuPool('keeper','legend',rival.squad)).toContain(rival.id);
  await expect(page.locator('.practice-progress')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(5);
});
