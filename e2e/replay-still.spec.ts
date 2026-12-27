import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Input,KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:GameController;store:typeof useGame}
interface ReplayCtl {sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void}
test('actual replay frame produces a nonblank PNG without changing cursor, seed, result or records',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.addInitScript(()=>{
    const shared:{name:string;type:string}[]=[];
    Object.assign(window,{__sharedReplay:shared});
    Object.defineProperty(navigator,'canShare',{configurable:true,value:(data:ShareData)=>!!data.files?.length});
    Object.defineProperty(navigator,'share',{configurable:true,value:async(data:ShareData)=>{for(const file of data.files??[])shared.push({name:file.name,type:file.type});}});
  });
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const actual=await page.evaluate(async()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,r=c as unknown as ReplayCtl;
    c.saveSettings({language:'en',tutorialDone:true});c.setSeed(17);
    c.startPractice({human:'shooter',view:'shooter',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'keeper',gaze:false});
    const s=r.sim;for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);r.tape(s);
    }
    if(!s.result)throw Error('No kick result');
    r.onResult();r.afterResult(false);c.practiceReview();
    const live=await c.practiceCaptureFrame();
    c.practiceSeek(-.2);
    const state=()=>{const g=store.getState();return {time:g.hud.reviewTimeline?.current,paused:g.hud.reviewPaused,seed:r.sim.o.seed,outcome:r.sim.result?.outcome,records:g.records.length};};
    const before=state(),file=await c.practiceCaptureFrame();
    if(!file)throw Error('PNG capture failed');
    const bitmap=await createImageBitmap(file);
    const sample=document.createElement('canvas');sample.width=sample.height=16;
    const ctx=sample.getContext('2d')!;ctx.drawImage(bitmap,0,0,16,16);
    const pixels=ctx.getImageData(0,0,16,16).data,colors=new Set<string>();
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]!>0)colors.add([pixels[i],pixels[i+1],pixels[i+2]].join(','));
    const size={width:bitmap.width,height:bitmap.height};bitmap.close();
    return {before,after:state(),live:!!live,type:file.type,bytes:file.size,colors:colors.size,...size};
  });
  expect(actual.live).toBe(false);
  expect(actual.type).toBe('image/png');expect(actual.bytes).toBeGreaterThan(1000);expect(actual.colors).toBeGreaterThan(5);
  expect(actual.width).toBeGreaterThan(0);expect(actual.height).toBeGreaterThan(0);
  expect(Math.max(actual.width,actual.height)).toBeLessThanOrEqual(2160);
  expect(actual.after).toEqual(actual.before);
  const capture=page.getByRole('button',{name:'Replay image',exact:true});
  await expect(capture).toBeVisible();
  await capture.click();
  const dialog=page.getByRole('dialog',{name:'Replay image'});
  await expect(dialog).toBeVisible();
  const preview=dialog.getByRole('img',{name:'Replay image'});
  await expect(preview).toBeVisible();
  await expect.poll(()=>preview.evaluate(img=>({width:(img as HTMLImageElement).naturalWidth,height:(img as HTMLImageElement).naturalHeight}))).toEqual({width:actual.width,height:actual.height});
  const shared=()=>page.evaluate(()=>(window as unknown as {__sharedReplay:unknown[]}).__sharedReplay);
  expect(await shared()).toEqual([]);
  const download=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Save image',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('pk-replay.png');
  await dialog.getByRole('button',{name:'Share image',exact:true}).click();
  await expect.poll(shared).toEqual([{name:'pk-replay.png',type:'image/png'}]);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  const after=await page.evaluate(()=>{const pk=window.__pk as unknown as Pk,g=pk.store.getState(),s=(pk.controller as unknown as ReplayCtl).sim;return {time:g.hud.reviewTimeline?.current,paused:g.hud.reviewPaused,seed:s.o.seed,outcome:s.result?.outcome,records:g.records.length};});
  expect(after).toEqual(actual.before);

});
