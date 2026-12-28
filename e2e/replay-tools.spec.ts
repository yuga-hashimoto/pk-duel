import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Input,KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:GameController;store:typeof useGame}
interface ReplayCtl {sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void}

test('compact review leaves the pitch visible and secondary replay controls remain accessible',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:568,height:320});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,r=c as unknown as ReplayCtl;
    c.saveSettings({language:'ja',tutorialDone:true});c.setSeed(17);
    c.startPractice({human:'keeper',view:'keeper',difficulty:'pro',shooter:'ragna',keeper:'mizuno',patch:{},scale:1,marks:'shooter',gaze:false,cpuRunUp:'normal',technique:'instep'});
    const s=r.sim,input:Input={start:false,look:0,feint:0,shot:null,dive:null,pending:null};
    for(let i=0;i<1800&&s.t<4.2;i++){s.step(input);r.tape(s);}
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);c.practiceReview();c.practiceSeek(-.6);
  });
  const bar=page.locator('.drill-controls'),details=bar.locator('.replay-tools-open');
  await expect(details).toBeVisible();
  const size=page.viewportSize()!;
  const bounds=await bar.boundingBox();expect(bounds).not.toBeNull();
  expect(bounds!.height).toBeLessThanOrEqual(size.height*.46);
  expect(bounds!.y).toBeGreaterThan(100);
  await expect(bar.locator('.replay-scrubber')).toBeVisible();
  await expect(bar.getByRole('button',{name:'再生',exact:true})).toBeVisible();
  await expect(bar.getByRole('button',{name:'同じ条件で再挑戦',exact:true})).toBeVisible();
  await expect(page.locator('.decision-toggle')).toBeVisible();
  const state=()=>page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk,h=store.getState().hud;return {seed:(c as unknown as ReplayCtl).sim.o.seed,time:h.reviewTimeline?.current,paused:h.reviewPaused,records:store.getState().records.length,marks:h.reviewMarks,loop:!!h.reviewLoop};});
  const original=await state();
  await details.click();
  const tools=page.locator('.replay-tools-dialog');
  await expect(tools).toBeVisible();
  expect(await state()).toEqual(original);
  await expect(tools.locator('.replay-runup-loop')).toBeVisible();
  await expect(tools.locator('.replay-capture')).toBeVisible();
  await tools.getByRole('button',{name:'合図を表示 · オン',exact:true}).click();
  expect((await state()).marks).toBe(false);
  await page.keyboard.press('Escape');
  await expect(tools).toHaveCount(0);
  await expect(details).toBeFocused();
  const {marks,...rest}=await state();expect(marks).toBe(false);
  const {marks:initialMarks,...initial}=original;expect(initialMarks).not.toBe(false);expect(rest).toEqual(initial);
  await details.click();await tools.getByRole('button',{name:'閉じる',exact:true}).click();
  await expect(tools).toHaveCount(0);
  await bar.getByRole('button',{name:'同じ条件で再挑戦',exact:true}).click();
  await expect(bar).toHaveCount(0);
  await expect(tools).toHaveCount(0);
});
