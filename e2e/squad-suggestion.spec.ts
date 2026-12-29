import {expect,test} from '@playwright/test';
import {cardOf,membersOf,squadStrength,validSquad} from '../src/core/cards';
import type {useClub} from '../src/app/club';
import {suggestSquad} from '../src/app/squadSuggestion';

test('a strength-based lineup preview is optional, preserves kick positions and applies only the reviewed owned roster',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true});
    const club=(window.__pk as unknown as {club:typeof useClub}).club,p=club.getState().profile;
    club.getState().set({profile:{...p,owned:{...p.owned,sofia_vale:10,silva:10,aoi:5}}});
    window.__pk.store.getState().set({screen:'team'});
    return club.getState().profile;
  });
  const plan=suggestSquad(before.squad,before.owned)!;expect(plan).not.toBeNull();expect(validSquad(plan.squad,before.owned)).toBe(true);
  const toggle=page.locator('.squad-suggest-toggle'),preview=page.locator('.squad-suggest-plan');
  const actual=()=>page.evaluate(()=>(window.__pk as unknown as {club:typeof useClub}).club.getState().profile);
  await expect(toggle).toContainText(`${plan.before} → ${plan.after}`);
  await expect(preview).toHaveCount(0);await toggle.click();
  await expect(preview).toBeVisible();await expect(preview.locator('li')).toHaveCount(plan.changes.length);
  for(const change of plan.changes)await expect(preview).toContainText(cardOf(change.to)!.profile.name.en);
  expect(await actual()).toEqual(before);
  expect(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth&&[...el.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>=44;}))).toBe(true);
  await preview.getByRole('button',{name:'Cancel'}).click();
  await expect(preview).toHaveCount(0);await expect(toggle).toBeFocused();expect(await actual()).toEqual(before);
  await toggle.click();await page.locator('.squad-suggest-apply').click();
  await expect(toggle).toHaveCount(0);await expect(page.locator('.squad button').first()).toBeFocused();const final=await actual();expect(final).toEqual({...before,squad:plan.squad});
  const retained=before.squad.takers.filter(id=>plan.squad.takers.includes(id));
  for(const id of retained)expect(plan.squad.takers.indexOf(id)).toBe(before.squad.takers.indexOf(id));
  expect(squadStrength(final.squad,final.owned)).toBe(plan.after);
  // The exact new lineup is usable offline and persisted by the existing squad path.
  await expect.poll(()=>page.evaluate(()=>new Promise<unknown>((resolve,reject)=>{
    const open=indexedDB.open('pk-duel');open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{const db=open.result,tx=db.transaction('kv','readonly'),get=tx.objectStore('kv').get('club');
      get.onsuccess=()=>{resolve(get.result?.squad);db.close();};get.onerror=()=>{reject(get.error);db.close();};};
  }))).toEqual(plan.squad);
  await page.reload();await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.store.getState().set({screen:'team'}));
  await expect(page.locator('.squad button')).toHaveCount(6);
  expect((await actual()).squad).toEqual(plan.squad);
  expect(await page.locator('.squad button img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')?.match(/([^/]+)\.webp(?:\?.*)?$/)?.[1]))).toEqual(membersOf(plan.squad));
  await expect(toggle).toHaveCount(0);
});
