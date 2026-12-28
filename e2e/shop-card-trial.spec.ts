import {expect,test,type Page} from '@playwright/test';
import {goalieSkill,takerSkill} from '../src/core/cards';
import {dayOf,featuredOf,shelfOf,weekOf} from '../src/core/economy';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';

interface Pk {controller:Pick<GameController,'saveSettings'|'practiceNext'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame;club:typeof useClub}
const NOW=Date.UTC(2026,11,28,12);

async function shopFixture(page:Page,isMobile:boolean){
  if(isMobile)await page.setViewportSize({width:320,height:568});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  // Exercise the real 3D and navigation with a deterministic shop snapshot
  // and no actual account, purchase, or API mutation.
  const writes:string[]=[];
  await page.route('**/api/**',r=>{if(r.request().method()==='POST')writes.push(r.request().url());return r.abort();});
  const before=await page.evaluate(now=>{
    const {controller,club,store}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'en',tutorialDone:true});
    const p=club.getState().profile;
    club.getState().set({net:'online',at:Date.now(),profile:{...p,now,coins:0,bought:[]}});
    return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};
  },NOW);
  const shelf=shelfOf(dayOf(NOW)),star=featuredOf(weekOf(NOW)),item=shelf.find(i=>!before.profile.owned[i.card.id])!;
  expect(item).toBeDefined();
  const openShop=()=>page.locator('.dock button').filter({hasText:'Shop'}).click();
  const findItem=()=>page.locator(`.shelf button:has(img[src*="/${item.card.id}.webp"])`);
  await openShop();
  return {before,writes,star,item,findItem};
}

// A full five-kick trial and the calendar-rotation checks each exercise real
// navigation, but do not need to share one browser context and deadline.
test('shop trials are free previews and return to the same current offer',async({page,isMobile})=>{
  const {before,writes,star,item,findItem}=await shopFixture(page,isMobile);
  await findItem().click();
  await expect(page.locator('.detail .training .big')).toBeDisabled();
  const trial=page.locator('.detail .card-trial');
  await expect(trial).toContainText('Lv.1');
  await expect(trial).toHaveAttribute('data-primary','');
  expect(await trial.evaluate(e=>{
    const r=e.getBoundingClientRect(),s=e.closest('section')!.getBoundingClientRect();
    return r.top>=s.top&&r.bottom<=s.bottom&&r.right<=innerWidth;
  })).toBe(true);
  await trial.click();
  await expect(page.locator('.score .trial-card-label')).toContainText('Not signed yet');
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  const card=item.card;
  expect(await page.evaluate(kind=>{
    const s=(window.__pk as unknown as Pk).controller.sim.o;
    return kind==='taker'?{id:s.shooter.id,human:s.human,skill:s.skill?.shooter}:{id:s.keeper.id,human:s.human,skill:s.skill?.keeper};
  },card.kind)).toEqual({id:card.id,human:card.kind==='taker'?'shooter':'keeper',skill:card.kind==='taker'?takerSkill(card,1):goalieSkill(card,1)});
  await page.locator('.pause').click();
  await expect(page.locator('.team-return')).toHaveCount(0);
  await page.locator('.shop-return').click();
  await expect(page.locator('.detail h2')).toHaveText(card.profile.name.en);
  await expect(page.locator('.detail .training .big')).toBeDisabled();
  await page.locator('.detail .back').click();
  await expect(page.locator('.shelf')).toBeVisible();
  await page.locator('.draws .face').click();
  await expect(page.locator('.detail h2')).toHaveText(star.profile.name.en);
  await page.locator('.detail .card-trial').click();
  for(let i=0;i<5;i++){
    if(i)await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
    await page.evaluate(()=>{
      const c=(window.__pk as unknown as Pk).controller,s=c.sim;
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.afterResult(false);
    });
  }
  await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-summary-back')).toContainText('Shop');
  await page.locator('.practice-summary-back').click();
  await expect(page.locator('.detail h2')).toHaveText(star.profile.name.en);
  await page.locator('.detail .back').click();
  expect(await page.evaluate(()=>{
    const {club,store}=window.__pk as unknown as Pk;
    return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};
  })).toEqual(before);
  expect(writes).toEqual([]);
});

test('shop trials never revive a daily or weekly offer that expires during practice',async({page,isMobile})=>{
  const {writes,item,findItem}=await shopFixture(page,isMobile),card=item.card;
  // A changed shop snapshot while practicing must not restore a stale offer.
  await findItem().click();await page.locator('.detail .card-trial').click();
  const newNow=Array.from({length:40},(_,i)=>NOW+(i+1)*86400000).find(n=>!shelfOf(dayOf(n)).some(v=>v.card.id===card.id)&&featuredOf(weekOf(n)).id!==card.id)!;
  expect(newNow).toBeDefined();
  await page.evaluate(now=>{
    const {club}=window.__pk as unknown as Pk;
    club.getState().set({at:Date.now(),profile:{...club.getState().profile,now}});
  },newNow);
  await page.locator('.pause').click();await page.locator('.shop-return').click();
  await expect(page.locator('.detail')).toHaveCount(0);await expect(page.locator('.shelf')).toBeVisible();await expect(findItem()).toHaveCount(0);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().shopReturn)).toBeNull();
  // A week can roll over while the profile itself remains cached. The
  // featured card is evaluated using the advancing server clock too.
  const currentStar=featuredOf(weekOf(newNow));
  await page.locator('.draws .face').click();await page.locator('.detail .card-trial').click();
  const later=Array.from({length:21},(_,i)=>newNow+(i+1)*86400000).find(n=>featuredOf(weekOf(n)).id!==currentStar.id&&!shelfOf(dayOf(n)).some(v=>v.card.id===currentStar.id))!;
  expect(later).toBeDefined();
  await page.evaluate(elapsed=>{
    const {club}=window.__pk as unknown as Pk;
    club.getState().set({at:Date.now()-elapsed});
  },later-newNow);
  await page.locator('.pause').click();await page.locator('.shop-return').click();
  await expect(page.locator('.detail')).toHaveCount(0);
  await expect(page.locator('.draws .face img')).toHaveAttribute('src',new RegExp('/'+featuredOf(weekOf(later)).id+'\\.webp'));
  expect(writes).toEqual([]);
});
