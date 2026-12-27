import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:GameController;store:typeof useGame}
interface Ctl {sim:KickSim;onResult():void}
test('actual active gamepad receives a goal feedback pulse only when vibration is enabled',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.addInitScript(()=>{
    const calls:{type:string;params:GamepadEffectParameters}[]=[];
    const pad={connected:true,index:0,id:'test gamepad',axes:[.8,0],buttons:Array.from({length:16},()=>({pressed:false,value:0})),
      vibrationActuator:{playEffect:(type:string,params:GamepadEffectParameters)=>{calls.push({type,params});return Promise.resolve('complete');}}};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
    Object.assign(window,{__rumble:calls});
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const result=await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,rc=c as unknown as Ctl;
    const calls=(window as unknown as {__rumble:{type:string;params:GamepadEffectParameters}[]}).__rumble;
    const run=(haptics:boolean)=>{
      c.saveSettings({haptics,language:'en',tutorialDone:true});
      c.startPractice({human:'shooter',view:'shooter',difficulty:'amateur',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:null,gaze:false});
      c.hub.enabled=true;c.hub.poll(performance.now());
      const s=rc.sim;for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick failed to finish');
      s.result.outcome='goal';rc.onResult();
      return c.hub.device;
    };
    const start=calls.length,device=run(true),after=calls.length;
    const pulse=calls.at(-1);
    run(false);
    return {device,pulse,enabledCount:after-start,disabledCount:calls.length-after};
  });
  expect(result.device).toBe('gamepad');
  expect(result.enabledCount).toBe(1);expect(result.disabledCount).toBe(0);
  expect(result.pulse?.type).toBe('dual-rumble');
  expect(result.pulse?.params.duration).toBeGreaterThan(0);
  expect(result.pulse?.params.strongMagnitude).toBeLessThanOrEqual(1);
});

test('a browser gamepad D-pad steers the keeper when the analogue stick is neutral',async({page})=>{
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const result=await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    const pad={connected:true,index:0,id:'dpad-only',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
    c.startPractice({human:'keeper',view:'keeper',difficulty:'amateur',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:null,gaze:false});
    c.hub.enabled=true;c.hub.poll(100);pad.buttons[12]!.pressed=true;pad.buttons[14]!.pressed=true;pad.buttons[0]!.pressed=true;c.hub.poll(120);
    return {dive:c.hub.sample(121).dive,device:c.hub.device};
  });
  expect(result).toEqual({dive:{x:3,y:1.85},device:'gamepad'});
});
