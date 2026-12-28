import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';
interface Pk {controller:Pick<GameController,'saveSettings'>&{showing:string|null;stage:string};club:typeof useClub}

test('home uses the correct live backdrop when rotating or resizing, without reviving it outside home',async({page})=>{
  const portrait={width:390,height:844},landscape={width:844,height:390};
  await page.setViewportSize(landscape);
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const ace=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'en',tutorialDone:true});
    return club.getState().profile.squad.takers[0];
  });
  const shown=()=>page.evaluate(()=>{const {controller}=window.__pk as unknown as Pk;return {id:controller.showing,stage:controller.stage};});
  await expect.poll(shown).toEqual({id:null,stage:'menu'});
  await page.setViewportSize(portrait);
  await expect.poll(shown).toEqual({id:ace,stage:'show'});
  await page.setViewportSize(landscape);
  await expect.poll(shown).toEqual({id:null,stage:'menu'});
  await page.setViewportSize(portrait);
  await expect.poll(shown).toEqual({id:ace,stage:'show'});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(page.locator('.panel')).toBeVisible();
  await expect.poll(shown).toEqual({id:null,stage:'menu'});
  await page.setViewportSize(landscape);await page.setViewportSize(portrait);
  await expect.poll(shown).toEqual({id:null,stage:'menu'});
  await page.locator('.panel .back').click();
  await expect(page.locator('.title')).toBeVisible();
  await expect.poll(shown).toEqual({id:ace,stage:'show'});
});
