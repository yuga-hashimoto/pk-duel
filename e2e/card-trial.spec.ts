import {expect,test,type Page} from '@playwright/test';
import {cardOf,goalieSkill,takerSkill} from '../src/core/cards';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';

interface Pk {controller:Pick<GameController,'saveSettings'|'practiceNext'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame;club:typeof useClub}
test('acquired nonstarters can be tested at their actual level and return to the same card and slot',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const taker=cardOf('aoi')!,keeper=cardOf('silva')!;
  if(taker.kind!=='taker'||keeper.kind!=='keeper')throw Error('Unexpected test cards');
  const before=await page.evaluate(foot=>{
    const {controller,club,store}=window.__pk as unknown as Pk,p=club.getState().profile;
    controller.saveSettings({language:'en',tutorialDone:true,foot:foot==='right'?'left':'right'});
    club.getState().set({profile:{...p,owned:{...p.owned,aoi:3,silva:2}}});
    return {squad:p.squad,coins:p.coins,owned:club.getState().profile.owned,records:store.getState().records.length};
  },taker.profile.foot);
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  const pick=async(id:string)=>{
    const search=page.locator('.album-filters input[type="search"]');
    await search.fill(cardOf(id)!.profile.name.en);
    await page.locator(`.album button:has(img[src*="/${id}.webp"])`).click();
    await page.locator('.detail .card-trial').click();
  };
  await page.locator('.squad button').nth(2).click();
  const filters=page.locator('.album-filters'),search=filters.locator('input');
  await filters.getByRole('button',{name:'Signed',exact:true}).click();
  await filters.getByRole('button',{name:'Strength',exact:true}).click();
  await filters.locator('.album-advanced-toggle').click();
  await pick('aoi');
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.3');
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  await expect(page.locator('.signature-coach')).toContainText('Signature kick');
  const state=await page.evaluate(()=>{
    const s=(window.__pk as unknown as Pk).controller.sim.o;
    return {id:s.shooter.id,human:s.human,foot:s.playerFoot,skill:s.skill?.shooter};
  });
  expect(state).toMatchObject({id:'aoi',human:'shooter',foot:taker.profile.foot,skill:takerSkill(taker,3)});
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
  await expect(page.locator('.practice-summary .trial-card-label')).toContainText('Lv.3');
  await page.locator('.practice-summary-back').click();
  await expect(page.locator('.detail h2')).toHaveText(taker.profile.name.en);
  await expect(page.locator('.lineup-compare')).toContainText('#2');
  await page.locator('.detail .back').click();
  await expect(page.locator('.album')).toBeVisible();
  await expect(page.locator('.squad button[aria-pressed=true] small')).toHaveText('2');
  await expect(search).toHaveValue(taker.profile.name.en);
  await expect(filters.getByRole('button',{name:'Signed',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(filters.getByRole('button',{name:'Strength',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(filters.locator('.album-advanced-toggle')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('.album button')).toHaveCount(1);
  await page.locator('.panel .tabs button').filter({hasText:'Keepers'}).click();
  await page.locator('.squad button').first().click();
  await pick('silva');
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.2');
  expect(await page.evaluate(()=>{
    const s=(window.__pk as unknown as Pk).controller.sim.o;return {id:s.keeper.id,human:s.human,skill:s.skill?.keeper};
  })).toMatchObject({id:'silva',human:'keeper',skill:goalieSkill(keeper,2)});
  await page.locator('.pause').click();
  await page.locator('.team-return').click();
  await expect(page.locator('.detail h2')).toHaveText(keeper.profile.name.en);
  await expect(page.locator('.lineup-compare')).toContainText('GK');
  await page.locator('.detail .back').click();
  await expect(page.locator('.panel .tabs button[aria-pressed=true]')).toHaveText('Keepers');
  await expect(page.locator('.album')).toBeVisible();
  await expect(search).toHaveValue(keeper.profile.name.en);
  await expect(filters.locator('.album-advanced-toggle')).toHaveAttribute('aria-expanded','true');
  await page.locator('.dock button').filter({hasText:'Home'}).click();
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  await expect(search).toHaveValue('');
  await expect(filters.locator('.album-advanced-toggle')).toHaveAttribute('aria-expanded','false');
  expect(await page.evaluate(()=>{
    const {club,store}=window.__pk as unknown as Pk,p=club.getState().profile;
    return {squad:p.squad,coins:p.coins,owned:p.owned,records:store.getState().records.length};
  })).toEqual(before);
});


async function unownedTrial(page:Page,isMobile:boolean){
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller,club,store}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'en',tutorialDone:true});
    return {profile:club.getState().profile,records:store.getState().records,practiceRecords:store.getState().settings.practiceRecords};
  });
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  const preview=async(id:string)=>{
    const card=cardOf(id)!;
    expect(before.profile.owned[id]).toBeUndefined();
    // The album intentionally does not expose an unowned player's name to search.
    await page.locator('.album-filters').getByRole('button',{name:'Not signed',exact:true}).click();
    const hidden=page.locator(`.album button:has(img[src*="/${id}.webp"])`);
    for(let n=0;n<10&&await hidden.count()===0;n++)await page.locator('.album-more').click();
    await expect(hidden.locator('.card.dark')).toBeVisible();
    await hidden.scrollIntoViewIfNeeded();
    const albumState={count:await page.locator('.album button').count(),scroll:await page.locator('.panel .body').evaluate(el=>el.scrollTop)};
    await hidden.click();
    const button=page.locator('.detail .card-trial');
    await expect(button).toContainText('Lv.1');
    await expect(button).toContainText('Not signed yet');
    await button.click();
    await expect(page.locator('.score .trial-card-label')).toContainText('Lv.1');
    await expect(page.locator('.score .trial-card-label')).toContainText('Not signed yet');
    expect(await page.evaluate(kind=>{
      const s=(window.__pk as unknown as Pk).controller.sim.o;
      return kind==='taker'?{id:s.shooter.id,human:s.human,skill:s.skill?.shooter}:{id:s.keeper.id,human:s.human,skill:s.skill?.keeper};
    },card.kind)).toMatchObject({id,human:card.kind==='taker'?'shooter':'keeper',skill:card.kind==='taker'?takerSkill(card,1):goalieSkill(card,1)});
    return albumState;
  };
  const unchanged=async()=>expect(await page.evaluate(()=>{
    const {club,store}=window.__pk as unknown as Pk;
    return {profile:club.getState().profile,records:store.getState().records,practiceRecords:store.getState().settings.practiceRecords};
  })).toEqual(before);
  return {preview,unchanged};
}

// Keep the complete five-kick/nested-retry flow in its own browser context.
// The keeper and deep-album cases below exercise the other routes without
// combining three rendering-heavy trials into one 90-second deadline.
test('an unowned taker is previewed at Lv.1, including nested retry, without acquisition or records',async({page,isMobile})=>{
  const {preview,unchanged}=await unownedTrial(page,isMobile);
  const initial=await preview('sofia_vale');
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
  await expect(page.locator('.practice-summary .trial-card-label')).toContainText('Not signed yet');
  await page.locator('.practice-retry-attempt').click();
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.1');
  await expect(page.locator('.score .trial-card-label')).toContainText('Not signed yet');
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  await page.locator('.pause').click();
  await expect(page.locator('.veil .team-return')).toHaveCount(0);
  await page.locator('.veil .practice-review-return').click();
  await expect(page.locator('.practice-summary .trial-card-label')).toContainText('Not signed yet');
  await expect(page.locator('.practice-summary .practice-summary-score b')).toContainText('/5');
  await page.locator('.practice-summary-back').click();
  await expect(page.locator('.detail h2')).toHaveText(cardOf('sofia_vale')!.profile.name.en);
  await page.locator('.detail .back').click();
  await expect(page.locator('.album-filters').getByRole('button',{name:'Not signed',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.album button')).toHaveCount(initial.count);
  await expect.poll(async()=>Math.abs(await page.locator('.panel .body').evaluate(el=>el.scrollTop)-initial.scroll)).toBeLessThan(4);
  await unchanged();
});

test('unowned keeper and deep taker previews restore the album without acquisition, records, or squad changes',async({page,isMobile})=>{
  const {preview,unchanged}=await unownedTrial(page,isMobile);
  await page.locator('.panel .tabs button').filter({hasText:'Keepers'}).click();
  await preview('silva');
  await page.locator('.pause').click();
  await page.locator('.team-return').click();
  await expect(page.locator('.detail h2')).toHaveText(cardOf('silva')!.profile.name.en);
  await expect(page.locator('.detail .card-trial')).toContainText('Not signed yet');
  await page.locator('.detail .back').click();
  await expect(page.locator('.panel .tabs button[aria-pressed=true]')).toHaveText('Keepers');
  await expect(page.locator('.album')).toBeVisible();
  // A much later unowned card must return to the loaded page and scroll position,
  // not force the player to page through the long catalog again.
  await page.locator('.panel .tabs button').filter({hasText:'Takers'}).click();
  const deep=await preview('nyberg');
  expect(deep.count).toBeGreaterThan(36);
  expect(deep.scroll).toBeGreaterThan(0);
  await page.locator('.pause').click();
  await page.locator('.team-return').click();
  await expect(page.locator('.detail h2')).toHaveText(cardOf('nyberg')!.profile.name.en);
  await page.locator('.detail .back').click();
  await expect(page.locator('.album button')).toHaveCount(deep.count);
  await expect.poll(async()=>Math.abs(await page.locator('.panel .body').evaluate(el=>el.scrollTop)-deep.scroll)).toBeLessThan(4);
  await unchanged();
});
