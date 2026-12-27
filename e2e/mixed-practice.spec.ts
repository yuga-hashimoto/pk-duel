import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import {cpuPool} from '../src/core/cpu';
import {cardOf} from '../src/core/cards';
type Pk={controller:Pick<GameController,'practiceRetry'|'practiceNext'>&{sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame;club:typeof useClub};

test('mixed-opponent practice changes the eligible CPU, retains exact retries and never writes fixed-drill records',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true}));
  await page.locator('.solo-line').click();await page.locator('.modes button').filter({hasText:/^Drills$/}).click();
  await page.getByRole('group',{name:'Role',exact:true}).getByRole('button',{name:'Goalkeeper',exact:true}).click();
  const random=page.locator('.players button').filter({hasText:'Surprise me'});
  await random.click();await expect(random).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.practice-personal-best')).toHaveCount(0);
  await page.locator('.panel footer .big').click();
  const setup=()=>page.evaluate(()=>{
    const {controller:c,store,club}=window.__pk as unknown as Pk;
    return {id:c.sim.o.shooter.id,seed:c.sim.o.seed,squad:club.getState().profile.squad,difficulty:store.getState().hud.difficulty,choice:store.getState().settings.practice.opponents.keeper};
  });
  const first=await setup();expect(first.choice).toBe('random');
  const pool=cpuPool('taker',first.difficulty,first.squad);expect(pool).toContain(first.id);
  const finish=()=>page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    // Isolate record eligibility from shooting balance: give the drill a success.
    s.result.outcome='saved';c.onResult();c.afterResult(false);
  });
  await finish();
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceRetry());
  expect(await setup()).toEqual(first);
  await finish();
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  const second=await setup();expect(pool).toContain(second.id);expect(second.id).not.toBe(first.id);expect(second.seed).not.toBe(first.seed);
  await finish();await page.locator('.drill-controls .practice-finish').click();
  const summary=page.locator('.practice-summary');
  await expect(summary).toContainText('Surprise me');
  await expect(summary.locator('.practice-recent-detail .practice-recent-opponent')).toContainText(cardOf(second.id)!.profile.name.en);
  await summary.locator('.practice-recent li button').first().click();
  await expect(summary.locator('.practice-recent-detail .practice-recent-opponent')).toContainText(cardOf(first.id)!.profile.name.en);
  expect(await page.evaluate(()=>{const s=(window.__pk as unknown as Pk).store.getState();return {records:s.records.length,bests:s.settings.practiceRecords.length};})).toEqual({records:0,bests:0});
  const rivals=summary.locator('.practice-rival-breakdown li');
  await expect(rivals).toHaveCount(2);
  const chosen=summary.locator(`.practice-rival-breakdown li[data-practice-rival="${first.id}"]`);
  await expect(chosen.locator('b')).toHaveText('2/2');
  await chosen.getByRole('button').click();
  const focused=await setup();expect(focused.id).toBe(first.id);expect(focused.choice).toBe('random');
  await finish();
  await page.locator('.practice-review-return').click();
  await expect(summary.locator('.practice-summary-score b')).toHaveText('3/3');
  await summary.locator('.practice-summary-back').click();
  await expect(page.locator('.last-practice')).toContainText('Surprise me');
});
