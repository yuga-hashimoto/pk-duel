import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk { controller:GameController;store:typeof useGame }
interface Ctl {sim:KickSim}
test('offline practice freezes immediately on controller loss and can resume with touch or mouse',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.addInitScript(()=>{
    const disconnected={value:false};
    const pad={connected:true,index:0,id:'test controller',axes:[.8,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    Object.assign(window,{__controllerDisconnected:disconnected,__controllerPad:pad});
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>disconnected.value?[]:[pad]});
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({human:'keeper',view:'keeper',difficulty:'amateur',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:null,gaze:false});
  });
  await page.waitForFunction(()=>{const {controller:c}=window.__pk as unknown as Pk;return c.hub.enabled&&c.hub.device==='gamepad';});
  const state=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=(c as unknown as Ctl).sim;
    const before=s.t;
    (window as unknown as {__controllerDisconnected:{value:boolean}}).__controllerDisconnected.value=true;
    c.frame(performance.now());
    return {before,after:s.t,paused:store.getState().paused,reason:store.getState().pauseReason,device:c.hub.device,seed:s.o.seed};
  });
  expect(state.paused).toBe(true);expect(state.reason).toBe('controller');expect(state.after).toBe(state.before);expect(state.device).not.toBe('gamepad');
  await expect(page.getByRole('status').filter({hasText:'Controller disconnected'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>{const {controller:c}=window.__pk as unknown as Pk;return(c as unknown as Ctl).sim.t;})).toBe(state.before);
  // A replacement/reconnected controller with A already held must not
  // accidentally activate the focused resume button.
  await page.evaluate(()=>{
    const w=window as unknown as {__controllerDisconnected:{value:boolean};__controllerPad:{buttons:{pressed:boolean}[]}};
    w.__controllerPad.buttons[0]!.pressed=true;w.__controllerDisconnected.value=false;
  });
  await page.waitForTimeout(150);
  expect(await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;return {paused:store.getState().paused,time:(c as unknown as Ctl).sim.t};})).toEqual({paused:true,time:state.before});
  await page.evaluate(()=>{(window as unknown as {__controllerPad:{buttons:{pressed:boolean}[]}}).__controllerPad.buttons[0]!.pressed=false;});
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Controller disconnected'})).toHaveCount(0);
  const resumed=await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;return {paused:store.getState().paused,reason:store.getState().pauseReason,seed:(c as unknown as Ctl).sim.o.seed};});
  expect(resumed).toEqual({paused:false,reason:null,seed:state.seed});
});
