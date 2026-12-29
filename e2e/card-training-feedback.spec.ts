import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';
import type {Profile} from '../src/core/account';
import {cardOf,figuresOf,MAX_LEVEL,strengthOf} from '../src/core/cards';
import {trainPrice,trainPriceToMax} from '../src/core/economy';

interface PK {controller:Pick<GameController,'saveSettings'>;club:typeof useClub}
const card=cardOf('astra')!;
test('only confirmed training celebrates strength gain and MAX, with no extra purchase',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.emulateMedia({reducedMotion:isMobile?'reduce':'no-preference'});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  let profile:Profile=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'ja',tutorialDone:true});
    const p={...club.getState().profile,id:'training-fixture',coins:100000,owned:{...club.getState().profile.owned,astra:8,aoi:9}};
    club.getState().set({profile:p,net:'online'});return p;
  });
  const calls:unknown[]=[],unexpected:string[]=[];let reject=true;
  await page.route('**/api/**',async route=>{
    if(!route.request().url().endsWith('/api/train')||route.request().method()!=='POST'){if(route.request().method()==='POST')unexpected.push(route.request().url());await route.abort();return;}
    const body=route.request().postDataJSON() as {card:string;level:number;pay:string};
    calls.push(body);
    if(reject){reject=false;await route.fulfill({status:400,json:{error:'coins'}});return;}
    expect(body.card).toBe(card.id);expect(body.level).toBe(profile.owned[card.id]);expect(body.pay).toBe('coins');
    profile={...profile,coins:profile.coins-trainPrice(card,body.level)!,owned:{...profile.owned,[card.id]:body.level+1}};
    await route.fulfill({status:200,json:profile});
  });
  await page.locator('.dock button').filter({hasText:'カード'}).click();
  await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  const gain=page.locator('.training-gain'),train=page.locator('.training button').first();
  const plan=page.locator('.training-plan');
  await expect(plan).toContainText(trainPriceToMax(card,8).toLocaleString());
  await expect(plan).toContainText(`${strengthOf(card,8)} → ${strengthOf(card,MAX_LEVEL)}`);
  expect(calls).toEqual([]);expect(await page.evaluate(()=>(window.__pk as unknown as PK).club.getState().profile)).toEqual(profile);
  await expect(gain).toHaveCount(0);
  await train.click();await expect(page.locator('.training .warn')).toBeVisible();await expect(gain).toHaveCount(0);
  await expect(plan).toContainText(trainPriceToMax(card,8).toLocaleString());
  await train.click();
  await expect(gain).toContainText(`${strengthOf(card,8)} → ${strengthOf(card,9)}`);
  await expect(gain).toHaveAttribute('data-max','false');
  await expect(plan).toContainText(trainPriceToMax(card,9).toLocaleString());
  await train.click();
  await expect(gain).toContainText(`${strengthOf(card,9)} → ${strengthOf(card,10)}`);
  await expect(gain).toHaveAttribute('data-max','true');await expect(gain).toContainText('MAX');
  await expect(page.locator('.detail .max-badge')).toHaveText('MAX');
  await expect(train).toHaveCount(0);
  await expect(plan).toHaveCount(0);
  const box=await gain.boundingBox();expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await gain.evaluate(el=>getComputedStyle(el,'::before').animationName)).toBe(isMobile?'none':'earned-max-sweep');
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).club.getState().profile)).toEqual(profile);
  expect(calls).toEqual([8,8,9].map(level=>({card:card.id,level,pay:'coins'})));expect(unexpected).toEqual([]);
  await page.locator('.detail .back').click();await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  await expect(page.locator('.detail .max-badge')).toHaveText('MAX');await expect(gain).toHaveCount(0);
  await page.locator('.detail .back').click();await page.locator('.album button:has(img[src*="/aoi.webp"])').click();
  await page.evaluate(()=>{const {club}=window.__pk as unknown as PK,p=club.getState().profile;club.getState().set({profile:{...p,owned:{...p.owned,aoi:10}}});});
  await expect(page.locator('.detail .max-badge')).toHaveText('MAX');await expect(gain).toHaveCount(0);
  expect(calls).toHaveLength(3);
});

test('a longer localized MAX confirmation is fully visible immediately on a small display',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  let profile:Profile=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'de',tutorialDone:true});
    const p={...club.getState().profile,id:'training-fixture',coins:100000,owned:{...club.getState().profile.owned,astra:9}};
    club.getState().set({profile:p,net:'online'});return p;
  });
  await page.route('**/api/**',async route=>{
    if(!route.request().url().endsWith('/api/train')||route.request().method()!=='POST'){await route.abort();return;}
    expect(route.request().postDataJSON()).toEqual({card:card.id,level:9,pay:'coins'});
    profile={...profile,coins:profile.coins-trainPrice(card,9)!,owned:{...profile.owned,[card.id]:10}};
    await route.fulfill({status:200,json:profile});
  });
  await page.locator('.dock button').nth(2).click();await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  await page.locator('.training button').first().click();
  const gain=page.locator('.training-gain');
  await expect(gain).toHaveAttribute('data-max','true');
  const box=await gain.boundingBox();expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(568);
  expect(await gain.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
});

test('remaining MAX training cost is informational offline and fits on a small card detail',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before:Profile=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'de',tutorialDone:true});
    const p={...club.getState().profile,coins:100,owned:{...club.getState().profile.owned,astra:3}};
    club.getState().set({profile:p,net:'offline'});return p;
  });
  const posted:string[]=[];await page.route('**/api/**',async route=>{if(route.request().method()==='POST')posted.push(route.request().url());await route.abort();});
  await page.locator('.dock button').nth(2).click();await page.locator('.album button:has(img[src*="/astra.webp"])').click();
  const plan=page.locator('.training-plan');
  await expect(plan).toContainText('Münzen bis MAX');await expect(plan).toContainText(trainPriceToMax(card,3).toLocaleString());
  await expect(plan).toContainText(`${strengthOf(card,3)} → ${strengthOf(card,MAX_LEVEL)}`);
  await expect(plan.locator('button')).toHaveCount(0);await expect(page.locator('.training button')).toHaveCount(0);
  // Center the whole block inside the scrollable detail, rather than relying
  // on nearest-edge scroll rounding at fractional mobile CSS pixels.
  await plan.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  expect(await plan.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.scrollWidth<=e.clientWidth;})).toBe(true);
  const projection=plan.locator('.training-projection'),toggle=projection.locator('summary'),rows=projection.locator('li');
  await expect(projection).not.toHaveAttribute('open','');
  if(isMobile)await toggle.tap();else {await toggle.focus();await toggle.press('Enter');}
  await expect(projection).toHaveAttribute('open','');
  await expect(rows.locator('strong')).toHaveText(figuresOf(card,3).map((v,i)=>`${v} → ${figuresOf(card,MAX_LEVEL)[i]}`));
  await expect(page.locator('.figures li strong')).toHaveText(figuresOf(card,3).map(String));
  expect(await projection.evaluate(e=>e.scrollWidth<=e.clientWidth&&[...e.querySelectorAll('li')].every(row=>row.scrollWidth<=row.clientWidth))).toBe(true);
  await toggle.click();await expect(projection).not.toHaveAttribute('open','');
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).club.getState().profile)).toEqual(before);
  expect(posted).toEqual([]);
  await page.locator('.detail .back').click();await page.locator('.album button:has(.card.dark)').first().click();
  await expect(plan).toHaveCount(0);expect(posted).toEqual([]);
});
