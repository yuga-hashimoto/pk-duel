import {expect,test} from '@playwright/test';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:{sim:KickSim;startCup():void;onResult():void;advance():void;saveSettings(p:object):void};store:typeof useGame}

test('a completed shootout creates a real anonymous 1080px PNG with correct goal marks and local download',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'ja',cup:{stage:2,best:2,medals:0}});
    c.startCup();
    for(let n=0;n<10&&store.getState().screen==='play';n++){
      const s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      // Fix the verdict only: this test exercises rendering the score, not shooting balance.
      s.result.outcome=s.o.human==='shooter'?'goal':'miss';
      c.onResult();c.advance();
    }
  });
  await expect(page.locator('.res-title')).toHaveText('優勝');
  await page.getByRole('button',{name:'結果を共有'}).first().click();
  await expect(page.locator('.res-preview textarea')).toHaveValue(`ピケスタ  3–0\nあなた  ●●●\n対戦相手  ○○○\n${new URL(page.url()).origin}/?via=share&hl=ja`);
  const preview=page.locator('.score-image img');
  await expect(preview).toBeVisible();
  const info=await preview.evaluate(async(el:HTMLImageElement)=>{
    const blob=await fetch(el.src).then(r=>r.blob()),bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);
    const pixel=(x:number,y:number)=>Array.from(ctx.getImageData(x,y,1,1).data);
    const signature=Array.from(new Uint8Array(await blob.arrayBuffer()).slice(0,8));
    bitmap.close();
    return {width:canvas.width,height:canvas.height,type:blob.type,signature,goal:pixel(103,554),miss:pixel(103,780)};
  });
  expect(info.width).toBe(1080);expect(info.height).toBe(1080);
  expect(info.type).toBe('image/png');expect(info.signature).toEqual([137,80,78,71,13,10,26,10]);
  expect(info.goal).toEqual([213,255,66,255]);expect(info.miss).toEqual([20,35,57,255]);
  expect(await page.locator('.res-preview').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'画像を保存'}).click();
  const file=await download;expect(file.suggestedFilename()).toBe('pk-score.png');expect(await file.failure()).toBeNull();
});

test('a normal three-kick keeper result shares the actual saves and played difficulty as an anonymous PNG',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  // Mock only the OS-facing Web Share boundary; exercise the rendered button
  // and actual score text in Chromium without opening an external app.
  await page.addInitScript(()=>{
    const target=[] as ShareData[];
    Object.defineProperty(window,'__sharedScore',{value:target});
    Object.defineProperty(navigator,'share',{configurable:true,value:async(data:ShareData)=>{target.push(data);}});
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk&{controller:{startMatch:(cfg:{mode:'keeper';difficulty:'legend';soloLength:3;opponent:null})=>void}};
    c.saveSettings({language:'en',difficulty:'pro',tutorialDone:true});
    c.startMatch({mode:'keeper',difficulty:'legend',soloLength:3,opponent:null});
    for(const outcome of ['saved','miss','goal'] as const){
      const s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome=outcome;c.onResult();c.advance();
    }
    if(store.getState().screen!=='result')throw Error('Series did not finish');
  });
  await page.getByRole('button',{name:'Share score'}).first().click();
  const text=page.locator('.res-preview textarea');
  await expect(text).toHaveValue(/Goalkeeper · Legend\nSaves 1\/3\n●○○\nhttp:\/\/localhost:\d+\/\?via=share$/);
  const expectedText=await text.inputValue();
  await page.locator('.res-preview > button').click();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {__sharedScore:ShareData[]}).__sharedScore)).toEqual([{text:expectedText}]);
  const preview=page.locator('.score-image img');await expect(preview).toBeVisible();
  const info=await preview.evaluate(async(el:HTMLImageElement)=>{
    const blob=await fetch(el.src).then(r=>r.blob()),bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);
    const pixel=(x:number,y:number)=>Array.from(ctx.getImageData(x,y,1,1).data);
    bitmap.close();return {width:canvas.width,height:canvas.height,type:blob.type,save:pixel(360,774),miss:pixel(540,774)};
  });
  expect(info).toEqual({width:1080,height:1080,type:'image/png',save:[213,255,66,255],miss:[20,35,57,255]});
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Save image'}).click();
  expect((await download).suggestedFilename()).toBe('pk-solo.png');
});
