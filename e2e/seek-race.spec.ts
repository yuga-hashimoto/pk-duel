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

test('an unconfirmed room handshake stops at the connection deadline instead of hanging or announcing play',async({page})=>{
  let tickets=0;
  await page.routeWebSocket(/\/api\/queue$/,ws=>ws.onMessage(()=>ws.send(JSON.stringify({k:'room',id:'silent',ticket:'test'}))));
  await page.routeWebSocket(/\/api\/room\/silent$/,ws=>ws.onMessage(message=>{if(JSON.parse(String(message)).ticket==='test')tickets++;}));
  await page.clock.install({time:new Date('2026-12-28T00:00:00Z')});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(async()=>{
    const {controller:c}=window.__pk as unknown as {controller:GameController};
    c.club.connect=async()=>true;c.club.token='test-only';
    await c.seek({mode:'friend'});
  });
  await expect.poll(()=>tickets).toBe(1);
  await page.clock.fastForward(15000);
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().duel?.phase)).toBe('failed');
});

test('a silent initial matchmaking handshake stops without submitting another queue request',async({page})=>{
  let requests=0;
  await page.routeWebSocket(/\/api\/queue$/,ws=>ws.onMessage(()=>{requests++;}));
  await page.clock.install({time:new Date('2026-12-28T00:00:00Z')});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(async()=>{
    const {controller:c}=window.__pk as unknown as {controller:GameController};
    c.club.connect=async()=>true;c.club.token='test-only';
    await c.seek({mode:'friend'});
  });
  await expect.poll(()=>requests).toBe(1);
  await page.clock.fastForward(31000);
  await expect.poll(()=>page.evaluate(()=>(window.__pk.store as unknown as typeof useGame).getState().duel?.phase)).toBe('failed');
  expect(requests).toBe(1);
});

test('a real friend-code waiting screen copies leading zeroes and can be cancelled by keyboard',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:568});
  await page.routeWebSocket(/\/api\/queue$/,ws=>ws.onMessage(()=>ws.send(JSON.stringify({k:'waiting',code:'0042'}))));
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(async()=>{
    const {controller:c}=window.__pk as unknown as {controller:GameController};
    c.saveSettings({language:'en',tutorialDone:true});c.club.connect=async()=>true;c.club.token='test-only-not-a-code';
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(text:string)=>{document.body.dataset.copiedCode=text;}},configurable:true});
    await c.seek({mode:'friend'});
  });
  const code=page.locator('.seek .code');
  await expect(code).toHaveValue('0042');
  await page.getByRole('button',{name:'Copy',exact:true}).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied-code','0042');
  await expect(page.locator('.seek [role="status"]')).toHaveText('Copied');
  expect(await page.locator('.seek').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.seek')).toHaveCount(0);
});
