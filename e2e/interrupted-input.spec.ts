import {expect,test} from '@playwright/test';
import type {InputHub} from '../src/input/hub';

test('browser pointer cancellation and gamepad reconnect never commit a stale shot',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const result=await page.evaluate(()=>{
    const {hub}=window.__pk.controller as unknown as {hub:InputHub};
    const stage=document.getElementById('stage')!,t=performance.now();
    const rect=stage.getBoundingClientRect(),x=rect.width*.4,y=rect.height*.7;
    const send=(kind:string,dx:number,dy:number,offset:number)=>{
      const e=new PointerEvent(kind,{pointerId:1,pointerType:'touch',clientX:x+dx,clientY:y+dy,bubbles:true,cancelable:true});
      Object.defineProperty(e,'timeStamp',{value:t+offset});stage.dispatchEvent(e);
    };
    const old=Object.getOwnPropertyDescriptor(navigator,'getGamepads');
    const pad={connected:true,axes:[1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    let connected=true;
    try{
      hub.reset('shooter');hub.enabled=true;
      send('pointerdown',0,0,0);send('pointermove',70,-70,40);
      const hadSwipe=hub.drawing;
      send('lostpointercapture',70,-70,45);send('pointerup',100,-100,55);
      const cancelled=hub.sample(t+60).shot===null&&!hub.touching&&hub.swipe.length===0;
      Object.defineProperty(navigator,'getGamepads',{value:()=>connected?[pad]:[],configurable:true});
      const a=pad.buttons[0]!;
      hub.poll(t+100);a.pressed=true;hub.poll(t+120);a.pressed=false;hub.poll(t+130);
      const started=hub.sample(t+130).start;
      a.pressed=true;hub.poll(t+150);
      const charging=!!hub.sample(t+160).pending?.();
      connected=false;hub.poll(t+170);const disconnected=hub.sample(t+175).pending?.()===null;
      connected=true;hub.poll(t+180);a.pressed=false;hub.poll(t+190);
      const reconnect=hub.sample(t+190).shot===null;
      a.pressed=true;hub.poll(t+210);a.pressed=false;hub.poll(t+320);
      const next=hub.sample(t+320).shot;
      return {hadSwipe,cancelled,started,charging,disconnected,reconnect,next:!!next&&next.aim.x>2};
    }finally{
      if(old)Object.defineProperty(navigator,'getGamepads',old);else Reflect.deleteProperty(navigator,'getGamepads');
      hub.reset('none');hub.enabled=false;
    }
  });
  expect(result).toEqual({hadSwipe:true,cancelled:true,started:true,charging:true,disconnected:true,reconnect:true,next:true});
});
