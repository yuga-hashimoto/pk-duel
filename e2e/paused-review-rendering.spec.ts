import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Input,KickSim} from '../src/core/session';

interface View {frame(...args:unknown[]):void;drawCalls?:number}
interface Pk {controller:GameController;view:View}
interface ReplayCtl {sim:KickSim;tape(s:KickSim):void;onResult():void;afterResult(skip:boolean):void}
const frames=(page:Page,n:number)=>page.evaluate(async n=>{for(let i=0;i<n;i++)await new Promise<void>(r=>requestAnimationFrame(()=>r()));},n);
const draws=(page:Page)=>page.evaluate(()=>(window.__pk as unknown as Pk).view.drawCalls!);

test('a frozen practice replay redraws only for a seek, camera angle or resize and resumes normally',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({human:'shooter',view:'shooter',difficulty:'pro',shooter:'aoi',keeper:'mizuno',patch:{},scale:1,marks:'keeper',gaze:false});
    const r=c as unknown as ReplayCtl,s=r.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);r.tape(s);
    }
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);c.practiceReview();c.practiceSeek(-.2);
    const {view}=window.__pk as unknown as Pk,frame=view.frame.bind(view);
    view.drawCalls=0;view.frame=(...args)=>{view.drawCalls!++;frame(...args);};
  });
  await expect(page.locator('.review-info')).toContainText('-200ms');
  await frames(page,5);const frozen=await draws(page);expect(frozen).toBeGreaterThan(0);
  await frames(page,10);expect(await draws(page)).toBe(frozen);
  expect(await page.locator('.drill-controls > button').evaluateAll(buttons=>buttons.every(b=>b.getBoundingClientRect().height>=44))).toBe(true);
  const rate=page.locator('.replay-rate');await expect(rate).toContainText('50%');
  await rate.click();await expect(rate).toContainText('100%');
  await rate.click();await expect(rate).toContainText('25%');
  await frames(page,5);expect(await draws(page)).toBe(frozen);
  await expect(page.locator('.review-info')).toContainText('-200ms');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceSeek(-.1));
  await expect(page.locator('.review-info')).toContainText('-100ms');
  await frames(page,5);expect(await draws(page)).toBe(frozen+1);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceAngle());
  await expect.poll(()=>draws(page)).toBe(frozen+2);await frames(page,5);expect(await draws(page)).toBe(frozen+2);
  const old=page.viewportSize()!;await page.setViewportSize({width:old.width+24,height:old.height-20});
  await expect.poll(()=>draws(page)).toBeGreaterThan(frozen+2);await frames(page,5);
  const resized=await draws(page);await frames(page,8);expect(await draws(page)).toBe(resized);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceToggle());await expect.poll(()=>draws(page)).toBeGreaterThan(resized);
});
