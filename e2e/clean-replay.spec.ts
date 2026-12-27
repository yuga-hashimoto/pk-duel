import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Input,KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:GameController;store:typeof useGame}
interface ReplayCtl {sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void}

test('clean practice replay hides the overlays and a stage tap restores them without skipping or seeking',async({page,isMobile})=>{
  const size=isMobile?{width:320,height:568}:{width:800,height:450};
  await page.setViewportSize(size);
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,r=c as unknown as ReplayCtl;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({human:'shooter',view:'shooter',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'keeper',gaze:false});
    const s=r.sim;for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);r.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);c.practiceReview();c.practiceSeek(-.2);
  });
  await expect(page.locator('.review-info')).toContainText('-200ms');
  const state=()=>page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk,h=store.getState().hud;return {seed:(c as unknown as ReplayCtl).sim.o.seed,time:h.reviewInfo?.time,paused:h.reviewPaused,replay:h.replay,records:store.getState().records.length,hidden:!!h.reviewHidden};});
  const before=await state();
  await page.getByRole('button',{name:'Hide controls',exact:true}).click();
  const show=page.getByRole('button',{name:'Show controls',exact:true});
  await expect(show).toBeVisible();
  await expect(page.locator('.drill-controls,.score,.decision-review')).toHaveCount(0);
  expect(await state()).toEqual({...before,hidden:true});
  const box=await show.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(size.width);
  if(isMobile)await page.touchscreen.tap(size.width/2,size.height/2);else await page.mouse.click(size.width/2,size.height/2);
  await expect(page.locator('.review-info')).toContainText('-200ms');
  expect(await state()).toEqual(before);
  await page.getByRole('button',{name:'Hide controls',exact:true}).click();await show.click();
  await expect(page.locator('.review-info')).toContainText('-200ms');expect(await state()).toEqual(before);
});
