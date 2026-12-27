import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';
import {COURSES} from '../src/app/scenarios';

test('a returning player chooses an individual motion lesson without replaying the full tutorial',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();
  const toggle=page.locator('.lesson-select-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(page.locator('[data-lesson-step]')).toHaveCount(COURSES.full.length);
  await expect(page.locator('[data-lesson-step="0"]')).toContainText('Demo');
  const bait=page.locator('[data-lesson-step="8"]');await expect(bait).toContainText('Bait the shooter');
  expect(await page.locator('.lesson-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await bait.click();
  await expect(page.locator('.tut h3')).toHaveText('Bait the shooter');
  await expect(page.locator('.tut small')).toHaveText('9 / 10');
  expect(await page.evaluate(()=>{
    const g=(window.__pk.store as unknown as typeof useGame).getState();
    return {course:g.hud.tutorial?.course,step:g.hud.tutorial?.step,role:g.hud.role,mode:g.hud.mode,single:g.hud.tutorial?.single,records:g.records.length};
  })).toEqual({course:'full',step:8,role:'keeper',mode:'tutorial',single:true,records:0});
  await page.locator('.tut-actions').getByRole('button',{name:'Skip',exact:true}).click();
  await expect(page.locator('.lesson-select-toggle')).toHaveAttribute('aria-expanded','true');
  await page.locator('[data-lesson-step="0"]').click();
  await expect(page.locator('.tut h3')).toHaveText('Watch the plant foot and hips');
  await page.locator('.tut-actions').getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.locator('.lesson-select-toggle')).toHaveAttribute('aria-expanded','true');
  expect(await page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().records.length)).toBe(0);
});

test('an actual passed lesson is remembered after reload, without credit for skipped onboarding or other lessons',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();
  const toggle=page.locator('.lesson-select-toggle');
  await expect(toggle).toContainText('0/10');await toggle.click();
  await page.locator('[data-lesson-step="4"]').click();
  const passed=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as {controller:{sim:import('../src/core/session').KickSim;onResult():void},store:typeof useGame};
    const s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const shot=s.armed&&!s.locked&&s.t>=-.15?{technique:'inside' as const,aim:{x:2,y:1},power:.8,curl:0}:null;
      s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
    }
    if(!s.result)throw Error('Lesson kick did not finish');
    c.onResult();return store.getState().hud.tutorial?.done;
  });
  expect(passed).toBe(true);
  await page.locator('.tut-actions').getByRole('button',{name:'Back',exact:true}).click();
  await expect(toggle).toContainText('1/10');
  await expect(page.locator('[data-lesson-step="4"]')).toHaveAttribute('data-complete','true');
  await expect(page.locator('[data-lesson-step="4"]')).toContainText('Completed');
  await expect(page.locator('.lesson-next')).toContainText('Watch the plant foot and hips');
  await expect(page.locator('[data-lesson-step="8"]')).toHaveAttribute('data-complete','false');
  await page.locator('[data-lesson-step="8"]').click();
  await page.locator('.tut-actions').getByRole('button',{name:'Skip',exact:true}).click();
  await expect(toggle).toContainText('1/10');
  await expect.poll(()=>page.evaluate(()=>new Promise<boolean>(resolve=>{
    const request=indexedDB.open('pk-duel');request.onerror=()=>resolve(false);
    request.onsuccess=()=>{const db=request.result,get=db.transaction('kv').objectStore('kv').get('settings');
      get.onsuccess=()=>{const result=get.result?.tutorialProgress;db.close();resolve(Array.isArray(result)&&result.length===1&&result[0]==='t5');};
      get.onerror=()=>{db.close();resolve(false);};
    };
  }))).toBe(true);
  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await expect(toggle).toContainText('1/10');await toggle.click();
  await expect(page.locator('[data-lesson-step="4"]')).toHaveAttribute('data-complete','true');
  expect(await page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().records.length)).toBe(0);
});
