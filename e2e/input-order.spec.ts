import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';

test('the live browser input hub consumes hardware-timestamp order rather than mixed-device delivery order',async({page})=>{
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const actions=await page.evaluate(()=>{
    const c=(window.__pk as unknown as {controller:GameController}).controller;
    c.stop();const hub=c.hub;hub.reset('keeper');hub.enabled=true;
    const key=new KeyboardEvent('keydown',{code:'KeyD',bubbles:true,cancelable:true});
    Object.defineProperty(key,'timeStamp',{value:100});window.dispatchEvent(key);
    hub.feint(-1,40);
    const early=hub.sample(50),late=hub.sample(100);
    return {early:{feint:early.feint,dive:early.dive},late:{feint:late.feint,dive:late.dive}};
  });
  expect(actions.early).toEqual({feint:1,dive:null});
  expect(actions.late.feint).toBe(0);expect(actions.late.dive?.x).toBeLessThan(0);
});
