import {expect,test} from '@playwright/test';
import type {useGame} from '../src/app/store';

interface Pk {store:typeof useGame;controller:{saveSettings(p:object):void}}

test('saved practice presets survive reload and load into the draft without starting or changing match settings',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'en',tutorialDone:true});
    store.getState().set({screen:'practice'});
  });
  const choice=(group:string,label:string)=>page.getByRole('group',{name:group,exact:true}).getByRole('button',{name:label,exact:true});
  await choice('Role','Shooter').click();
  await choice('Speed','50%').click();
  await choice('Target area','Six-zone challenge').click();
  await page.locator('.levels').getByRole('button',{name:'Pro',exact:true}).click();
  await page.locator('[data-opponent="brandt"]').click();
  await page.locator('.practice-presets-toggle').click();
  const presets=page.locator('.practice-presets'),first=presets.locator('[data-preset="0"]'),second=presets.locator('[data-preset="1"]');
  await first.locator('.preset-save').click();
  await expect(first).toContainText('Shooter · Pro · 50%');
  await choice('Role','Goalkeeper').click();
  await choice('Speed','100%').click();
  await second.locator('.preset-save').click();
  await expect(second).toContainText('Goalkeeper · Pro · 100%');
  expect(await presets.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>{const s=(window.__pk as unknown as Pk).store.getState();return {screen:s.screen,difficulty:s.settings.difficulty,last:s.settings.practice.role};})).toEqual({screen:'practice',difficulty:'amateur',last:'keeper'});
  // Wait for both real IndexedDB entries, not merely the optimistic in-memory draft.
  await expect.poll(()=>page.evaluate(()=>new Promise<boolean>(resolve=>{
    const req=indexedDB.open('pk-duel');req.onerror=()=>resolve(false);
    req.onsuccess=()=>{const db=req.result;const get=db.transaction('kv').objectStore('kv').get('settings');
      get.onsuccess=()=>{const ok=Array.isArray(get.result?.practicePresets)&&get.result.practicePresets[0]?.role==='shooter'&&get.result.practicePresets[1]?.role==='keeper';db.close();resolve(ok);};
      get.onerror=()=>{db.close();resolve(false);};
    };
  }))).toBe(true);
  await page.reload();await page.waitForSelector('.title');
  await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().set({screen:'practice'}));
  await page.locator('.practice-presets-toggle').click();
  await expect(first).toContainText('Shooter · Pro · 50%');
  await first.locator('.preset-load').click();
  await expect(choice('Role','Shooter')).toHaveAttribute('aria-pressed','true');
  await expect(choice('Speed','50%')).toHaveAttribute('aria-pressed','true');
  await expect(choice('Target area','Six-zone challenge')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-opponent="brandt"]')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().screen)).toBe('practice');
  await page.locator('.panel footer .big').click();
  await expect.poll(()=>page.evaluate(()=>{const s=(window.__pk as unknown as Pk).store.getState();return {role:s.hud.role,tour:!!s.hud.targetTour,pace:s.hud.practicePace?.current,difficulty:s.settings.difficulty,last:s.settings.practice.role};})).toEqual({role:'shooter',tour:true,pace:.5,difficulty:'amateur',last:'shooter'});
  await page.locator('.pause').click();await page.getByRole('button',{name:'Quit to title',exact:true}).click();
  await page.locator('.solo-line').click();
  await page.locator('.preset-quick-toggle').click();
  const quick=page.locator('.preset-quick');
  await expect(quick.locator('[data-quick-preset="1"]')).toContainText('Goalkeeper · Pro · 100%');
  expect(await quick.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await quick.locator('[data-quick-preset="1"] .preset-quick-start').click();
  await expect.poll(()=>page.evaluate(()=>{const s=(window.__pk as unknown as Pk).store.getState();return {role:s.hud.role,pace:s.hud.practicePace?.current,difficulty:s.settings.difficulty,last:s.settings.practice.role,records:s.records.length};})).toEqual({role:'keeper',pace:1,difficulty:'amateur',last:'keeper',records:0});

});
