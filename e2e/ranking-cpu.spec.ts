import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';

test('the season rankings show real dedicated CPU ladder entries, not weekly challenges',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:568});
  await page.goto('/?quality=low');
  await expect(page.locator('.me .tier')).toBeVisible();
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.dock button').filter({hasText:/Ranking/}).click();
  await expect(page.locator('.table li[data-cpu="true"]').first()).toBeVisible();
  await expect(page.getByText('Weekly PK challenge',{exact:true})).toHaveCount(0);
  const actual=await page.evaluate(async()=>{
    const c=(window.__pk as unknown as {controller:GameController}).controller;
    return c.club.ranking();
  });
  expect(actual.cpuTeams).toBeGreaterThan(100);
  const first=page.locator('.table li[data-cpu="true"]').first();
  const name=await first.locator('.who > span').innerText();
  expect(name).toContain('CPU');
  expect(actual.rows.some(r=>r.cpu&&name.includes(r.name))).toBe(true);
  await expect(page.locator('.standing')).toContainText('CPU '+actual.cpuTeams);
  const count=await page.locator('.table li').count();
  await page.locator('.ranking-more').click();
  await expect(page.locator('.table li')).toHaveCount(count+30);
});
