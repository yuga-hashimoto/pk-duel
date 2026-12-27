import { expect, test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { useGame } from '../src/app/store';
import type { KickSim } from '../src/core/session';

interface Pk {
  controller: Pick<GameController,'saveSettings'|'startMatch'|'quit'> & {sim:KickSim;onResult():void};
  store: typeof useGame;
  view: {tier:string};
}

test('graphics choice shows actual tier and applies only after a safe restart with history preserved', async ({page,isMobile})=>{
  await page.setViewportSize(isMobile ? {width:320,height:568} : {width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    // Leave the persisted preference unchanged; the diagnostic URL is the effective tier, not a settings edit.
    c.saveSettings({language:'ja',tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'});
    const s=c.sim;
    for(let i=0;i<1600 && !s.result;i++) s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result) throw Error('Kick did not finish');
    c.onResult();c.quit();
  });
  await expect(page.locator('.title')).toBeVisible();
  await page.locator('.title header .back').click();
  const card=page.locator('.graphics-choice');
  await expect(card).toContainText('現在の画質: 低');
  await expect(card.locator('.quality-apply')).toHaveCount(0);
  await card.getByRole('button',{name:'中',exact:true}).click();
  await expect(card).toContainText('現在の画質: 低');
  await expect(card).toContainText('再起動後に反映');
  expect(await page.evaluate(()=> (window.__pk as unknown as Pk).store.getState().records.length)).toBe(1);
  const href=page.waitForURL(url=>!url.searchParams.has('quality'));
  await card.locator('.quality-apply').click();
  await href;
  await expect(page.locator('.title')).toBeVisible({timeout:45000});
  const after=await page.evaluate(()=>{
    const {store,view}=window.__pk as unknown as Pk;
    return {quality:store.getState().settings.quality,tier:view.tier,records:store.getState().records.length};
  });
  expect(after).toEqual({quality:'medium',tier:'medium',records:1});
  await page.locator('.title header .back').click();
  await expect(card).toContainText('現在の画質: 中');
  await expect(card.locator('.quality-apply')).toHaveCount(0);
});

test('a diagnostic URL quality override does not look like an unapplied settings change', async ({page})=>{
  await page.setViewportSize({width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{const {controller:c}=window.__pk as unknown as Pk;c.saveSettings({language:'ja',tutorialDone:true});});
  await page.locator('.title header .back').click();
  const card=page.locator('.graphics-choice');
  await expect(card).toContainText('現在の画質: 低');
  await expect(card.locator('.quality-apply')).toHaveCount(0);
  expect(await page.evaluate(()=> (window.__pk as unknown as Pk).store.getState().settings.quality)).toBe('auto');
  // Choosing the overridden tier is still an explicit preference change. Returning to the boot preference cancels it.
  await card.getByRole('button',{name:'低',exact:true}).click();
  await expect(card.locator('.quality-apply')).toBeVisible();
  await card.getByRole('button',{name:'自動',exact:true}).click();
  await expect(card.locator('.quality-apply')).toHaveCount(0);
});


// Separate from the expensive two-boot history/restart path above. A deterministic
// slow report exercises the recommendation, not a measurement of the CI machine.
test('a slow gameplay report suggests a lower tier without immediately applying it',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=medium&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller:c,store,view}=window.__pk as unknown as Pk;
    c.saveSettings({language:'ja',tutorialDone:true});
    Object.defineProperty(c,'gameplayPerformance',{value:{fps:34,p95Ms:42,samples:180},configurable:true});
    store.getState().set({screen:'settings'});
    return {tier:view.tier,records:store.getState().records.length,href:location.href};
  });
  expect(before.tier).toBe('medium');
  const card=page.locator('.graphics-choice'),suggestion=card.locator('.quality-suggestion');
  await expect(card).toContainText('現在の画質: 中');
  await expect(suggestion).toContainText('低画質');
  await suggestion.click();await expect(suggestion).toHaveCount(0);await expect(card.locator('.quality-apply')).toBeVisible();
  expect(await page.evaluate(()=>{const {store,view}=window.__pk as unknown as Pk;return {quality:store.getState().settings.quality,tier:view.tier,records:store.getState().records.length,href:location.href};})).toEqual({...before,quality:'low'});
});

test('a write failure after successful boot warns the player and disables a potentially lossy graphics reload',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().persistent)).toBe(true);
  await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(this:IDBObjectStore,...args:Parameters<typeof original>){
      if(this.name==='kv'&&args[1]==='settings')throw new DOMException('Simulated quota failure','QuotaExceededError');
      return original.apply(this,args);
    };
    (window.__pk as unknown as Pk).controller.saveSettings({language:'en',tutorialDone:true,quality:'medium'});
  });
  await expect(page.locator('.title .persistence-warning')).toContainText('Some records or settings may not have been saved');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().persistent)).toBe(false);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().settings.quality)).toBe('medium');
  await page.locator('.title header .back').click();
  await expect(page.locator('.panel .persistence-warning')).toBeVisible();
  await expect(page.locator('.quality-apply')).toBeDisabled();
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).view.tier)).toBe('low');
});

test('adaptive resolution applies a queued scale change on the next real browser draw',async({page})=>{
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const result=await page.evaluate(()=>{
    const {controller:c,view}=window.__pk as unknown as {controller:GameController;view:GameController['view']};
    c.stop();c.frame(performance.now()+16);
    const before=view.renderer.getPixelRatio();
    for(let i=0;i<90;i++)view.sampleResolution(1/30);
    const waiting=view.renderer.getPixelRatio();
    c.frame(performance.now()+32);
    const after=view.renderer.getPixelRatio();
    return {before,waiting,after};
  });
  expect(result.waiting).toBe(result.before);
  expect(result.after).toBeLessThan(result.before);
  expect(result.after).toBeGreaterThanOrEqual(result.before*.5);
});

test('a WebGL2 device without float render-target support falls back to a playable low tier',async({page})=>{
  await page.addInitScript(()=>{
    const original=WebGL2RenderingContext.prototype.getExtension;
    Object.defineProperty(WebGL2RenderingContext.prototype,'getExtension',{configurable:true,value:function(this:WebGL2RenderingContext,name:string){
      if(name==='EXT_color_buffer_float'||name==='EXT_color_buffer_half_float')return null;
      return Reflect.apply(original,this,[name]);
    }});
  });
  await page.goto('/?offline&quality=high&seed=17');await page.waitForSelector('.title');
  const state=await page.evaluate(()=>{
    const {controller:c,view,store}=window.__pk as unknown as {controller:GameController;view:GameController['view'];store:typeof useGame};
    c.saveSettings({language:'en',tutorialDone:true});
    c.startMatch({mode:'keeper',difficulty:'beginner',opponent:null,soloLength:3});
    return {tier:view.tier,screen:store.getState().screen,quality:store.getState().settings.quality,canvas:view.renderer.domElement.width};
  });
  expect(state.tier).toBe('low');expect(state.screen).toBe('play');
  expect(state.quality).toBe('auto');expect(state.canvas).toBeGreaterThan(0);
  await expect(page.locator('.score')).toBeVisible();
  await page.evaluate(()=>{(window.__pk as unknown as {controller:GameController}).controller.quit();});
  await page.locator('.title header .back').click();
  const card=page.locator('.graphics-choice');
  await expect(card.locator('.quality-fallback')).toContainText('This device cannot render HDR');
  await expect(card.locator('.quality-apply')).toHaveCount(0);
});
