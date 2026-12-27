import {expect,test} from '@playwright/test';
import {TAKERS,STARTERS,membersOf} from '../src/core/cards';
import type {KickSim} from '../src/core/session';

test('the expanded opponent menu finds any rival, limits rendering and keeps a chosen opponent when search changes',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:/^Goalkeeper$/}).click();
  const buttons=page.locator('[data-opponent]'),search=page.getByRole('searchbox',{name:'Search name, style or number'});
  await expect(buttons).toHaveCount(24);
  await page.locator('.opponent-more').click();await expect(buttons).toHaveCount(48);
  const mine=new Set(membersOf(STARTERS)),target=TAKERS.filter(c=>!mine.has(c.id)).at(-1)!;
  await expect(page.locator(`[data-opponent="${target.id}"]`)).toHaveCount(0);
  await search.fill('  '+target.profile.name.en.toUpperCase()+'  ');
  const rival=page.locator(`[data-opponent="${target.id}"]`);
  await expect(rival).toBeVisible();await rival.click();
  await expect(rival).toHaveAttribute('aria-pressed','true');
  const scout=page.locator('.opponent-scout');
  await expect(scout).toBeVisible();
  await search.fill('no-match-xyz-987');
  await expect(buttons).toHaveCount(1);
  await expect(rival).toHaveAttribute('aria-pressed','true');
  await expect(rival.locator('.opponent-pinned')).toHaveText('Selected opponent');
  await expect(page.locator('.opponent-count')).toContainText('0 shown');
  expect(await page.locator('.opponent-search').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.locator('.opponent-search button').click();
  await expect(search).toHaveValue('');
  await expect(buttons).toHaveCount(25); // 24-page plus the selected rival outside it
  await expect(rival).toHaveAttribute('aria-pressed','true');
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.evaluate(()=>(window.__pk as unknown as {controller:{sim:KickSim}}).controller.sim.o.shooter.id)).toBe(target.id);
});
