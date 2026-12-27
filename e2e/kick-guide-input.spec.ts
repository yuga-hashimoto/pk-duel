import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface Pk {controller:GameController;store:typeof useGame;club:typeof useClub}

test('close the swipe guide with Enter or Escape without starting a run-up or pausing the match',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,club}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startCardTrial(club.getState().profile.squad.takers[0]!);
  });
  const open=page.locator('.tools button'),dialog=page.locator('.sheet [role="dialog"]');
  const state=()=>page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    return {phase:c.sim?.phase,guide:c.hub.guideOpen,paused:store.getState().paused};
  });
  await open.click();await expect(dialog).toBeVisible();
  expect(await state()).toEqual({phase:'ready',guide:true,paused:false});
  await expect(dialog.getByRole('button',{name:'Close',exact:true})).toBeFocused();
  await page.keyboard.press('Enter');await expect(dialog).toHaveCount(0);
  expect(await state()).toEqual({phase:'ready',guide:false,paused:false});
  await open.click();await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  expect(await state()).toEqual({phase:'ready',guide:false,paused:false});
});
