import {expect,test} from '@playwright/test';

test('both new practice modes are ready to open without scrolling and display only real personal bests',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'ja',tutorialDone:true}));
  await page.locator('.solo-line').click();
  const fk=page.locator('.free-kick-entry'),cross=page.locator('.cross-finish-entry'),menu=page.locator('.panel .body');
  await expect(fk).toBeVisible();await expect(cross).toBeVisible();
  const fits=()=>menu.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return el.scrollTop===0&&['.free-kick-entry','.cross-finish-entry'].every(sel=>{
      const b=el.querySelector(sel)!.getBoundingClientRect();
      return b.top>=r.top&&b.bottom<=Math.min(r.bottom,innerHeight)&&b.left>=0&&b.right<=innerWidth;
    });
  });
  expect(await fits()).toBe(true);
  await expect(fk).not.toContainText('/5');await expect(cross).not.toContainText('/5');
  await page.evaluate(()=>window.__pk.controller.saveSettings({freeKickBest:0,guardedCrossBest:4}));
  await expect(fk).toContainText('0/5');await expect(cross).toContainText('4/5');
  expect(await fits()).toBe(true);
  await fk.click();await expect(page.locator('.free-kick-practice')).toBeVisible();
  await page.locator('.free-kick-practice header .back').click();
  await cross.click();await expect(page.locator('.header-practice')).toBeVisible();
  await page.locator('.header-practice header .back').click();
  await expect(fk).toContainText('0/5');await expect(cross).toContainText('4/5');
});
