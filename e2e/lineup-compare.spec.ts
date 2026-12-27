import { expect, test } from '@playwright/test';
import {cardOf,squadStrength,strengthOf} from '../src/core/cards';
import type {useClub} from '../src/app/club';

test('selecting a squad slot previews player tradeoffs and allows a confirmed swap only', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(() => {
    window.__pk.controller.saveSettings({ language: 'ja', tutorialDone: true });
    window.__pk.store.getState().set({ screen: 'team' });
  });
  const squad = page.locator('.squad button');
  await expect(squad).toHaveCount(6);
  const players = () => squad.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
  const initial = await players();
  await squad.nth(1).click();
  const card = page.locator('.album button').filter({ has: page.locator('img[src*="/sato.webp"]') });
  await card.click();
  await expect(page.locator('.lineup-compare')).toContainText('#1');
  await expect(page.locator('.figure-delta')).toHaveCount(6);
  await page.locator('.detail .back').click();
  expect(await players()).toEqual(initial);
  await expect(squad.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await card.click();
  await expect(page.locator('.lineup-compare')).toBeVisible();
  expect(await page.locator('.detail section').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'チームに入れる' }).click();
  await expect(squad.nth(1).locator('img')).toHaveAttribute('src', initial[2]!);
  expect(await players()).toEqual([initial[0], initial[2], initial[1], ...initial.slice(3)]);
});

test('album additions preview the exact default slot and complete team strength on a small screen',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    window.__pk.controller.saveSettings({language:'en',tutorialDone:true});
    const club=(window.__pk as unknown as {club:typeof useClub}).club,p=club.getState().profile,owned:Record<string,number>={...p.owned,aoi:3};
    club.getState().set({profile:{...p,owned}});
    window.__pk.store.getState().set({screen:'team'});
    return {squad:p.squad,owned};
  });
  const at=before.squad.takers.reduce((best,id,i)=>strengthOf(cardOf(id)!,before.owned[id]??1)<strengthOf(cardOf(before.squad.takers[best]!)!,before.owned[before.squad.takers[best]!]??1)?i:best,0);
  const after={...before.squad,takers:before.squad.takers.map((id,i)=>i===at?'aoi':id)};
  await page.locator('.album-filters input[type="search"]').fill(cardOf('aoi')!.profile.name.en);
  await page.locator('.album button:has(img[src*="/aoi.webp"])').click();
  const preview=page.locator('.lineup-compare');
  await expect(preview).toContainText('#'+(at+1));
  await expect(preview.locator('.lineup-team-strength')).toContainText(`${squadStrength(before.squad,before.owned)} → ${squadStrength(after,before.owned)}`);
  expect(await page.locator('.detail section').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  const actual=()=>page.evaluate(()=>(window.__pk as unknown as {club:typeof useClub}).club.getState().profile.squad);
  expect(await actual()).toEqual(before.squad);
  await page.getByRole('button',{name:'Add to the team'}).click();
  expect(await actual()).toEqual(after);
});
