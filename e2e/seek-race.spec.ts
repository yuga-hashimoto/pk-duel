import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';

test('cancelling and immediately searching again during sign-in opens exactly one queue',async({page})=>{
  const requests:unknown[]=[];
  await page.routeWebSocket(/\/api\/queue$/,ws=>{
    ws.onMessage(message=>{
      requests.push(JSON.parse(String(message)));
      ws.send(JSON.stringify({k:'waiting',code:'2222'}));
    });
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(async()=>{
    const {controller:c}=window.__pk as unknown as {controller:GameController};
    let release!:(ok:boolean)=>void;
    const waiting=new Promise<boolean>(r=>{release=r;});
    c.club.connect=()=>waiting;c.club.token='test-only';
    const first=c.seek({mode:'friend',code:'1111'});
    c.cancelSeek();
    const second=c.seek({mode:'friend',code:'2222'});
    release(true);await Promise.all([first,second]);
  });
  await expect.poll(()=>requests.length).toBe(1);
  expect(requests[0]).toMatchObject({mode:'friend',code:'2222'});
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().duel?.code)).toBe('2222');
  await page.evaluate(()=>(window.__pk as unknown as {controller:GameController}).controller.cancelSeek());
  expect(await page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().duel)).toBeNull();
});
