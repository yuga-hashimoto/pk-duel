import { expect, test } from '@playwright/test';
import type { KickSim,Input } from '../src/core/session';

test('opponent selection shows authentic CPU tendencies beside either role on narrow mobile and desktop', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:/ゴールキーパー|Goalkeeper/}).click();
  const scout = page.locator('.opponent-scout'), vega = page.locator('[data-opponent="vega"]');
  await expect(scout).toHaveCount(0);
  await vega.click();
  await expect(scout).toBeVisible();
  await expect(scout).toContainText(/強打88%|Power88%/);
  await expect(scout).toContainText(/フォーム 全力疾走助走 長い|Form Full SprintRun-up Long/);
  expect(await scout.evaluate(el=>el.previousElementSibling?.getAttribute('data-opponent'))).toBe('vega');
  expect(await scout.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.panel header .back').click();
  await page.locator('.modes button').filter({hasText:/シューター|Shooter/}).click();
  const brandt=page.locator('[data-opponent="brandt"]');
  await brandt.click();
  await expect(scout).toContainText(/早く飛ぶ85%|Dive early85%/);
  expect(await scout.evaluate(el=>el.previousElementSibling?.getAttribute('data-opponent'))).toBe('brandt');
  await page.locator('.players button').first().click();
  await expect(scout).toHaveCount(0);
  await brandt.click();
  await page.locator('.panel footer .big').click();
  await expect.poll(()=>page.evaluate(()=>(window.__pk.controller.sim as unknown as KickSim).o.keeper.id)).toBe('brandt');
  const scored=await page.evaluate(()=>{
    const c=window.__pk.controller as unknown as {sim:KickSim;tape(s:KickSim):void;onResult():void;quit():void},s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);c.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    const goal=s.result.outcome==='goal';c.onResult();c.quit();return goal;
  });
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:/シューター|Shooter/}).click();
  const recent=page.locator('[data-recent-rival="brandt"]');
  await expect(recent).toContainText(scored?'1/1':'0/1');
  expect(await page.locator('.recent-rivals').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await recent.click();
  await expect(recent).toHaveAttribute('aria-pressed','true');
  await expect(brandt).toHaveAttribute('aria-pressed','true');
  const history=scout.locator('.rival-history');
  await expect(history).toContainText(scored?'1/1':'0/1');
  await expect(history).toContainText(scored?'100%':'0%');
  expect(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);

});
