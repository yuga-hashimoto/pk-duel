import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import {HEADER_DIVE_CONTACT,HEADER_PRACTICE_PACE,type HeaderDrill,type HeaderAim} from '../src/core/headerDrill';
import {headerLane} from '../src/core/headerTarget';
import type {Vec2} from '../src/core/types';
interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
interface HeaderController {headerFrame(real:number):void;headerDrill:HeaderDrill;world:{crossing:Vec2|null}}
const finish=(page:Page)=>page.evaluate(()=>((window.__pk as unknown as PK).controller as unknown as HeaderController).headerFrame(5));
const label=(a:HeaderAim)=>a===-1?'Left':a===1?'Right':'Centre';
async function diveAtCue(page:Page,aim:HeaderAim,isMobile:boolean){
  await page.evaluate(({lead,pace})=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,d=c.headerDrill;
    const feed=(d as unknown as {feed:{arrival:number}}).feed;
    const stop=feed.arrival-lead,frame=c.headerFrame.bind(c);
    frame(Math.max(0,(stop-d.time)/pace));
    // Keep the simulation at its readable cue until the actual button event.
    c.headerFrame=(elapsed:number)=>{
      if(d!==c.headerDrill||d.inputAt!==null||d.result){c.headerFrame=frame;frame(elapsed);return;}
      if(d.time<stop)frame(Math.min(elapsed,.012));
    };
  },{lead:HEADER_DIVE_CONTACT+.05,pace:HEADER_PRACTICE_PACE});
  await page.waitForFunction(lead=>{
    const d=((window.__pk as unknown as PK).controller as unknown as HeaderController).headerDrill;
    return d.time>=(d as unknown as {feed:{arrival:number}}).feed.arrival-lead;
  },HEADER_DIVE_CONTACT+.05);
  const button=page.locator('.header-directions').getByRole('button',{name:label(aim),exact:true});
  if(isMobile)await button.tap();else await button.click();
  await finish(page);
}

test('header results show the actual dive timing and goal lane only after physical contact and adjudication',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller:c,store,club}=window.__pk as unknown as PK;c.saveSettings({language:'en',tutorialDone:true});
    const result={profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};
    store.getState().set({screen:'solo'});return result;
  });
  await page.getByRole('button',{name:/Diving header/}).click();
  const screen=page.locator('.header-practice'),timing=screen.locator('.header-contact-timing'),lane=screen.locator('.header-crossed-lane');
  const serve=screen.getByRole('button',{name:'Serve cross',exact:true}),retry=screen.getByRole('button',{name:'Retry same setup',exact:true});
  await expect(timing).toHaveCount(0);await expect(lane).toHaveCount(0);
  await serve.click();await expect(timing).toHaveCount(0);await expect(lane).toHaveCount(0);
  await diveAtCue(page,-1,isMobile);
  const observed=await page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller as unknown as HeaderController,d=c.headerDrill;
    return {lead:Math.round((d.contact!.time-d.inputAt!)*1000),crossing:c.world.crossing,result:d.result};
  });
  expect(observed.result).toBe('goal');expect(observed.crossing).not.toBeNull();
  expect(headerLane(observed.crossing!.x)).toBe(-1);
  await expect(screen.locator('.header-score')).toContainText('Goals 1/1');
  await expect(timing).toContainText(`Input -${observed.lead} ms`);await expect(timing).toContainText('ball contact = 0 ms');
  await expect(lane).toContainText('Left');
  for(const size of [page.viewportSize()!,{width:568,height:320}]){
    await page.setViewportSize(size);
    expect(await screen.evaluate(el=>{
      const header=el.querySelector('header')!.getBoundingClientRect(),footer=el.querySelector('footer')!.getBoundingClientRect();
      const t=el.querySelector('.header-contact-timing')!.getBoundingClientRect();
      return header.bottom<footer.top&&t.left>=0&&t.right<=innerWidth&&t.top>=footer.top&&t.bottom<=innerHeight;
    })).toBe(true);
  }
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await retry.click();await expect(timing).toHaveCount(0);await expect(lane).toHaveCount(0);
  await finish(page);await expect(screen.locator('.header-score')).toContainText('Goals 1/2');
  await expect(timing).toHaveCount(0);await expect(lane).toHaveCount(0);
  await screen.getByRole('button',{name:'5-cross challenge',exact:true}).click();
  await serve.click();await expect(timing).toHaveCount(0);
  const target=await page.evaluate(()=>{const h=(window.__pk as unknown as PK).store.getState().headerHud!;return h.challenge!.lanes[0]!;});
  await diveAtCue(page,target,isMobile);
  await expect(timing).toContainText('ball contact = 0 ms');await expect(lane).toContainText(label(target));
  await expect(screen.locator('.header-score')).toContainText('Target hits 1/1');
  await serve.click();await expect(timing).toHaveCount(0);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.interruptHeaderPractice());
  await expect(timing).toHaveCount(0);await expect(lane).toHaveCount(0);
  await expect(screen.locator('.header-score')).toContainText('Target hits 1/1');
  await screen.getByRole('button',{name:'Back',exact:true}).click();
  expect(await page.evaluate(()=>{
    const {store,club}=window.__pk as unknown as PK;return {profile:club.getState().profile,settings:store.getState().settings,records:store.getState().records};
  })).toEqual(before);
});
