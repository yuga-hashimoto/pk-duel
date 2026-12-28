import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Input,KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {ReplayBuffer} from '../src/app/replay';

interface Pk {controller:GameController;store:typeof useGame}
interface ReplayCtl {sim:KickSim;buffer:ReplayBuffer;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void}

test('clean practice replay hides the overlays and a stage tap restores them without skipping or seeking',async({page,isMobile})=>{
  const size=isMobile?{width:320,height:568}:{width:800,height:450};
  await page.setViewportSize(size);
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const time=await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,r=c as unknown as ReplayCtl;
    c.saveSettings({language:'en',tutorialDone:true});c.setSeed(17);
    c.startPractice({human:'shooter',view:'shooter',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'keeper',gaze:false});
    const s=r.sim;for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);r.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);c.practiceReview();
    // Seek a real recorded load cue so the renderer has visible markers to hide.
    let active:number|null=null;
    for(let t=r.buffer.start;t<Math.min(.15,r.buffer.end);t+=.01){
      const f=r.buffer.at(t);if(f&&(f.k<.5?f.a:f.b).load){active=t;break;}
    }
    if(active===null)throw Error('No recorded keeper load');
    c.practiceSeek(active);
    return Math.round(active*1000)+'ms';
  });
  await expect(page.locator('.review-info')).toContainText(time);
  const state=()=>page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk,h=store.getState().hud;return {seed:(c as unknown as ReplayCtl).sim.o.seed,time:h.reviewInfo?.time,paused:h.reviewPaused,replay:h.replay,records:store.getState().records.length,hidden:!!h.reviewHidden};});
  const markerCount=()=>page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    return (c.view as unknown as {marks:{visible:boolean}[]}).marks.filter(m=>m.visible).length;
  });
  await expect.poll(markerCount).toBeGreaterThan(0);
  const before=await state();
  const tools=page.locator('.replay-tools-dialog');await page.locator('.replay-tools-open').click();
  const cues=tools.getByRole('button',{name:'Show signs · On',exact:true});
  await cues.click();
  await expect(page.getByRole('button',{name:'Show signs · Off',exact:true})).toHaveAttribute('aria-pressed','false');
  await expect.poll(markerCount).toBe(0);expect(await state()).toEqual(before);
  await page.getByRole('button',{name:'Show signs · Off',exact:true}).click();
  await expect.poll(markerCount).toBeGreaterThan(0);expect(await state()).toEqual(before);
  await tools.getByRole('button',{name:'Close',exact:true}).click();
  // Tap precisely where the range slider will be restored. The revealing
  // gesture itself must not fall through to that newly mounted control.
  const slider=await page.locator('.replay-scrubber input').boundingBox();
  expect(slider).not.toBeNull();
  const tapX=slider!.x+slider!.width*.75,tapY=slider!.y+slider!.height/2;
  await page.getByRole('button',{name:'Hide controls',exact:true}).click();
  const show=page.getByRole('button',{name:'Show controls',exact:true});
  await expect(show).toBeVisible();
  await expect(page.locator('.drill-controls,.score,.decision-review')).toHaveCount(0);
  await expect.poll(markerCount).toBe(0);
  expect(await state()).toEqual({...before,hidden:true});
  const box=await show.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(size.width);
  if(isMobile)await page.touchscreen.tap(tapX,tapY);else await page.mouse.click(tapX,tapY);
  await expect(page.locator('.review-info')).toContainText(time);
  expect(await state()).toEqual(before);
  await expect.poll(markerCount).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Hide controls',exact:true}).click();await show.click();
  await expect(page.locator('.review-info')).toContainText(time);expect(await state()).toEqual(before);
});

test('the earliest stride remains inspectable after a completed longer goalkeeper drill',async({page})=>{
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const initial=await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,r=c as unknown as ReplayCtl;
    c.saveSettings({language:'en',tutorialDone:true});c.setSeed(17);
    c.startPractice({human:'keeper',view:'keeper',difficulty:'pro',shooter:'ragna',keeper:'mizuno',patch:{},scale:1,marks:'shooter',gaze:false,cpuRunUp:'normal',technique:'instep'});
    const s=r.sim,start=s.t,input:Input={start:false,look:0,feint:0,shot:null,dive:null,pending:null};
    for(let i=0;i<1800&&s.t<4.2;i++){s.step(input);r.tape(s);}
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);c.practiceReview();c.practiceSeek(start);
    return start;
  });
  const timeline=()=>page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().hud.reviewTimeline);
  await expect.poll(async()=>Math.abs((await timeline())!.start-initial)).toBeLessThan(.05);
  await expect.poll(async()=>Math.abs((await timeline())!.current-initial)).toBeLessThan(.05);
  await expect(page.locator('.replay-scrubber input')).toHaveValue('0');
  await page.locator('.replay-tools-open').click();
  const loop=page.locator('.replay-tools-dialog .replay-runup-loop');
  await expect(loop).toHaveAttribute('aria-pressed','false');
  await loop.click();await expect(loop).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>{const c=(window.__pk as unknown as Pk).controller;c.practiceSeek(-.025);c.practiceToggle();});
  await expect.poll(async()=> (await timeline())!.current).toBeLessThan(-.5);
  await expect(loop).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceSeek(.25));
  await expect(loop).toHaveAttribute('aria-pressed','false');
  await expect.poll(async()=> (await timeline())!.current).toBe(.25);
});
