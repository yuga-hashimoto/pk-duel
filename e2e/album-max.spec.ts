import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';
import {MAX_LEVEL} from '../src/core/cards';

interface Pk {controller:Pick<GameController,'saveSettings'>;club:typeof useClub}
test('MAX filters the current role without changing ownership, and fits small screens',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(max=>{
    const {controller,club}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'en',tutorialDone:true});
    const p=club.getState().profile,profile={...p,owned:{...p.owned,astra:max,mizuno:max,sato:max-1}};
    club.getState().set({profile});return profile;
  },MAX_LEVEL);
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  const max=page.getByRole('button',{name:'MAX (1)',exact:true}),album=page.locator('.album');
  await expect(max).toBeVisible();await max.click();
  await expect(max).toHaveAttribute('aria-pressed','true');
  await expect(album.locator('button')).toHaveCount(1);
  await expect(album.locator('img[src*="/astra.webp"]')).toBeVisible();
  expect(await page.locator('.album-filters').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.tabs button').nth(1).click();
  await expect(max).toHaveAttribute('aria-pressed','true');
  await expect(album.locator('button')).toHaveCount(1);
  await expect(album.locator('img[src*="/mizuno.webp"]')).toBeVisible();
  await page.locator('.album-reset').click();
  await expect(max).toHaveAttribute('aria-pressed','false');
  expect(await album.locator('button').count()).toBeGreaterThan(1);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).club.getState().profile)).toEqual(before);
});
