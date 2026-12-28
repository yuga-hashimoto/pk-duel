import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';

interface Pk{controller:Pick<GameController,'saveSettings'>;club:typeof useClub}
test('an owned MAX card creates a local share image without touching the team or account',async({page,context,isMobile},testInfo)=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.reload();await page.waitForSelector('.title');
  const before=await page.evaluate(language=>{
    const {controller,club}=window.__pk as unknown as Pk;
    controller.saveSettings({language,tutorialDone:true});
    const p=club.getState().profile;
    const profile={...p,owned:{...p.owned,astra:10}};
    club.getState().set({profile});return profile;
  },isMobile?'ja' as const:'en' as const);
  await page.locator('.dock button').filter({hasText:isMobile?'カード':'Cards'}).click();
  await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  await expect(page.locator('.detail.max-level .max-badge')).toHaveText('MAX');
  await context.setOffline(true);
  await page.locator('.card-share-button').click();
  const dialog=page.locator('.card-share-dialog');
  await expect(dialog).toBeVisible();
  const img=dialog.locator('img');await expect(img).toBeVisible();
  expect(await img.evaluate(el=>({w:(el as HTMLImageElement).naturalWidth,h:(el as HTMLImageElement).naturalHeight}))).toEqual({w:1080,h:1080});
  const box=await dialog.boundingBox();expect(box).not.toBeNull();expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const download=page.waitForEvent('download');await dialog.getByRole('button',{name:isMobile?'画像を保存':'Save image'}).click();
  const file=await download;expect(file.suggestedFilename()).toBe('pk-card-astra.png');
  await file.saveAs(testInfo.outputPath('card.png'));
  await dialog.getByRole('button',{name:isMobile?'閉じる':'Close'}).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).club.getState().profile)).toEqual(before);
  await page.locator('.detail .back').click();
  await page.locator('.album-filters').getByRole('button',{name:isMobile?'未獲得':'Not signed',exact:true}).click();
  await page.locator('.album button:has(.card.dark)').first().click();
  await expect(page.locator('.card-share-button')).toHaveCount(0);
  await context.setOffline(false);
});
