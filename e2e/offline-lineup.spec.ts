import {expect,test} from '@playwright/test';
import type {useClub} from '../src/app/club';

test('an offline lineup survives restarting the app and syncs to the same account on return',async({page})=>{
  test.setTimeout(150_000); // three full application boots on a software-rendered device
  await page.goto('/?quality=low');
  await expect(page.locator('.me .tier')).toBeVisible();
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  const read=()=>page.evaluate(()=>{
    const {profile,net}=(window.__pk as unknown as {club:typeof useClub}).club.getState();
    return {id:profile.id,squad:profile.squad,net};
  });
  const before=await read();
  expect(before.id).not.toBe('');
  const next={...before.squad,takers:[before.squad.takers[1]!,before.squad.takers[0]!,...before.squad.takers.slice(2)]};
  // Disable only API requests so a reload exercises persistence without depending on service-worker installation.
  await page.route('**/api/**',r=>r.abort());
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  await page.locator('.squad button').nth(1).click();
  await page.locator(`.album button:has(img[src*="/${before.squad.takers[1]}.webp"])`).click();
  await page.getByRole('button',{name:'Add to the team'}).click();
  await expect.poll(read).toMatchObject({id:before.id,squad:next,net:'offline'});
  await page.reload();await expect(page.locator('.title')).toBeVisible();
  await expect.poll(read).toMatchObject({id:before.id,squad:next,net:'offline'});
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  await expect(page.locator('.squad button').nth(1).locator('img')).toHaveAttribute('src',new RegExp('/'+next.takers[0]+'\\.webp(?:\\?.*)?$'));
  await page.unroute('**/api/**');
  const acknowledged=page.waitForResponse(r=>r.url().endsWith('/api/squad')&&r.ok());
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await acknowledged;
  await expect.poll(read).toMatchObject({id:before.id,squad:next,net:'online'});
  await page.reload();await expect(page.locator('.me .tier')).toBeVisible();
  await expect.poll(read).toMatchObject({id:before.id,squad:next,net:'online'});
});
