import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';
interface PK { controller:Pick<GameController,'saveSettings'>;club:typeof useClub }
test('max card detail and album change immediately at level ten, with a contained trial label',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:393,height:854});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const upgrade=async(level:number)=>page.evaluate(level=>{
    const {controller,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'ja',tutorialDone:true});
    const p=club.getState().profile;club.getState().set({profile:{...p,owned:{...p.owned,astra:level}}});
  },level);
  await upgrade(9);
  await page.locator('.dock button').filter({hasText:'カード'}).click();
  await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  await expect(page.locator('.detail .max-badge')).toHaveCount(0);
  await upgrade(10);
  await expect(page.locator('.detail.max-level .max-badge')).toHaveText('MAX');
  expect(await page.locator('.card-trial').evaluate(b=>{
    const small=b.querySelector('small')!;
    return b.getBoundingClientRect().bottom>=small.getBoundingClientRect().bottom;
  })).toBe(true);
  await page.locator('.detail .back').click();
  await expect(page.locator('.album article.max-level:has(img[src*="/astra.webp"]) .max-badge')).toHaveText('MAX');
});
