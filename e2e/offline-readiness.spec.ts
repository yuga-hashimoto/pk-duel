import {expect,test} from '@playwright/test';

test('offline startup badge waits for actual cached engines and notices a missing file',async({page})=>{
  await page.goto('/?offline&quality=low');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  const badge=page.locator('.offline-files');
  await expect(badge).toHaveText('Offline startup files ready',{timeout:45_000});
  await expect(badge).toHaveAttribute('data-ready','true');
  // Isolated browser test: simulate loss of only one cached engine.
  const deleted=await page.evaluate(async()=>{
    let removed=false;
    for(const name of await caches.keys()){
      const cache=await caches.open(name);
      for(const key of await cache.keys())if(key.url.includes('/physics-engine-'))removed=(await cache.delete(key))||removed;
    }
    document.dispatchEvent(new Event('visibilitychange'));
    return removed;
  });
  expect(deleted).toBe(true);
  await expect(badge).toHaveAttribute('data-ready','false');
  await expect(badge).toHaveText('Offline startup files not ready. Stay connected for now.');
});
