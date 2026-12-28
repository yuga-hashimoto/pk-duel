import { expect,test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { KickSim,Input } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface Pk {controller:GameController;store:typeof useGame}
interface TestPad {buttons:{pressed:boolean;value:number}[]}
type AccessibleController={sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void};

test('gamepad confirmation opens and closes practice analysis without skipping the recorded kick',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.addInitScript(()=>{
    const pad={connected:true,index:0,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
    Object.assign(window,{__testPad:pad});
  });
  const press=async(i:number,down:boolean)=>page.evaluate(({i,down})=>{
    const pad=(window as unknown as {__testPad:TestPad}).__testPad;
    Object.assign(pad.buttons[i]!,{pressed:down,value:down?1:0});
  },{i,down});
  const frames=()=>page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise<void>(r=>requestAnimationFrame(()=>r()));});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as Pk).controller;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({human:'shooter',view:'shooter',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'keeper',gaze:false});
  });
  const first=await page.evaluate(()=>{
    const c=window.__pk.controller as unknown as AccessibleController,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);c.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.afterResult(false);
    return s.o.seed;
  });
  await expect(page.locator('.drill-controls')).toBeVisible();
  const course=page.locator('.course-open');
  await course.focus();await press(0,true);
  const modal=page.locator('dialog[open]');
  await expect(modal).toBeVisible();
  await frames();await press(0,false);await frames();
  await modal.locator('button[data-primary]').focus();await press(0,true);
  await expect(modal).toHaveCount(0);
  // The held confirm must not fall through and reopen the underlying course dialog.
  await frames();await expect(modal).toHaveCount(0);
  await press(0,false);await frames();
  const primary=page.locator('.drill-controls [data-primary]');
  await primary.focus();await press(0,true);
  await expect(page.locator('.review-info')).toBeVisible();
  await frames();await press(0,false);await frames();
  const played=()=>page.evaluate(()=>{const {controller,store}=window.__pk as unknown as Pk;const sim=(controller as unknown as AccessibleController).sim,h=store.getState().hud;return {seed:sim.o.seed,replay:h.replay,attempts:h.practice?.attempts};});
  expect(await played()).toEqual({seed:first,replay:true,attempts:1});
  const tools=page.locator('.replay-tools-dialog'),details=page.locator('.replay-tools-open');
  await details.focus();await press(0,true);await expect(tools).toBeVisible();await frames();
  await press(0,false);await frames();
  await tools.locator('button[data-primary]').focus();await press(0,true);
  await expect(tools).toHaveCount(0);await frames();await expect(tools).toHaveCount(0);
  await press(0,false);await frames();
  await expect(details).toBeFocused();
  await press(0,true);await expect(tools).toBeVisible();await frames();await press(0,false);await frames();
  await press(1,true);await expect(tools).toHaveCount(0);await frames();await press(1,false);await frames();
  await expect(details).toBeFocused();expect(await played()).toEqual({seed:first,replay:true,attempts:1});
  await press(0,true);await expect(tools).toBeVisible();await frames();await press(0,false);await frames();
  // The native dialog owns input; pause must not leak into the game.
  await press(9,true);await frames();await expect(page.locator('.veil')).toHaveCount(0);await expect(tools).toBeVisible();
  await press(9,false);await frames();await press(1,true);await expect(tools).toHaveCount(0);await frames();await press(1,false);await frames();
  await press(9,true);await expect(page.locator('.veil')).toBeVisible();await frames();await press(9,false);await frames();
  await press(9,true);await expect(page.locator('.veil')).toHaveCount(0);await press(9,false);
  expect(await played()).toEqual({seed:first,replay:true,attempts:1});
  await expect(tools).toHaveCount(0);
});
