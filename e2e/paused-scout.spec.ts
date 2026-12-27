import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';

interface Pk {controller:GameController;store:typeof useGame}
test('a paused CPU match exposes the current opponent scout without advancing gameplay',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'pro',opponent:'brandt',soloLength:3});
  });
  await page.waitForFunction(()=>window.__pk.controller.hub.enabled);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.pause());
  const before=await page.evaluate(()=>window.__pk.controller.sim.t);
  await page.getByRole('button',{name:'Scouting note',exact:true}).click();
  const scout=page.locator('.pause-scout-body .opponent-scout');
  await expect(scout).toBeVisible();
  await expect(scout).toContainText('Dive early');
  await expect(scout).toContainText('85%');
  await expect(scout).toContainText('Base tendencies');
  const body=page.locator('.pause-scout-body');
  expect(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>window.__pk.controller.sim.t)).toBe(before);
  await page.locator('.pause-scout-actions').getByRole('button',{name:'Back',exact:true}).click();
  await expect(scout).toHaveCount(0);
  await page.locator('.veil').getByRole('button',{name:'Resume',exact:true}).click();
  await expect(page.locator('.veil')).toHaveCount(0);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().paused)).toBe(false);
});
