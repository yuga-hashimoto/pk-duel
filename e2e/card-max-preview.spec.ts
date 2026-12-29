import {expect,test,type Page} from '@playwright/test';
import {cardOf,goalieSkill,MAX_LEVEL,takerSkill} from '../src/core/cards';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface PK {controller:Pick<GameController,'saveSettings'|'practiceNext'> & {sim:KickSim;onResult():void;afterResult(skipped:boolean):void};store:typeof useGame;club:typeof useClub}
const snapshot=(page:Page)=>page.evaluate(()=>{const {club,store}=window.__pk as unknown as PK,g=store.getState();return {profile:club.getState().profile,settings:g.settings,records:g.records};});
async function boot(page:Page,isMobile:boolean){
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as PK,p=club.getState().profile;
    controller.saveSettings({language:'en',tutorialDone:true});
    club.getState().set({net:'offline',profile:{...p,owned:{...p.owned,aoi:3,silva:2}}});
  });
  const before=await snapshot(page),posted:string[]=[];
  await page.route('**/api/**',async route=>{if(route.request().method()==='POST')posted.push(route.request().url());await route.abort();});
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  return {before,posted};
}
async function pick(page:Page,id:string,slot:number){
  await page.locator('.squad button').nth(slot).click();
  await page.locator('.album-filters input[type="search"]').fill(cardOf(id)!.profile.name.en);
  await page.locator(`.album button:has(img[src*="/${id}.webp"])`).click();
  const max=page.locator('.card-trial-max');
  await expect(max).toContainText('MAX level preview');await expect(max).toContainText('No changes to owned level');await expect(max).toContainText('Same starting setups');
  await max.evaluate(e=>e.scrollIntoView({block:'center'}));
  expect(await max.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.scrollWidth<=e.clientWidth&&r.height>=44;})).toBe(true);
  await max.click();
  await expect(page.locator('.score.solo b').first()).toHaveText('MAX level preview');
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.10');
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  expect(await page.locator('.score .trial-card-label').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&e.scrollWidth<=e.clientWidth;})).toBe(true);
}
async function finishKick(page:Page){
  await page.evaluate(()=>{
    const c=(window.__pk as unknown as PK).controller,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');c.onResult();c.afterResult(false);
  });
}
test('an owned shooter can preview actual MAX ability for five kicks, including nested retry, without acquisition or records',async({page,isMobile})=>{
  const {before,posted}=await boot(page,isMobile),card=cardOf('aoi')!;if(card.kind!=='taker')throw Error('Expected shooter');
  await pick(page,card.id,2);
  const skill=()=>page.evaluate(()=>{const s=(window.__pk as unknown as PK).controller.sim.o;return {id:s.shooter.id,skill:s.skill?.shooter};});
  expect(await skill()).toEqual({id:card.id,skill:takerSkill(card,MAX_LEVEL)});
  let lastSeed=0;
  for(let i=0;i<5;i++){if(i)await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());lastSeed=await page.evaluate(()=>(window.__pk as unknown as PK).controller.sim.o.seed);await finishKick(page);}
  await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-summary .trial-card-label')).toContainText('MAX level preview');
  await expect(page.locator('.practice-summary .practice-summary-score b')).toContainText('/5');
  await page.locator('.practice-share-toggle').click();
  await expect(page.locator('.res-preview textarea')).toHaveValue(/MAX level preview/);
  await page.locator('.practice-share-toggle').click();
  await page.locator('.practice-retry-attempt').click();
  await expect(page.locator('.score.solo b').first()).toHaveText('MAX level preview');
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.10');
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  expect(await skill()).toEqual({id:card.id,skill:takerSkill(card,MAX_LEVEL)});
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).controller.sim.o.seed)).toBe(lastSeed);
  await page.locator('.pause').click();await expect(page.locator('.veil .team-return')).toHaveCount(0);
  await page.locator('.veil .practice-review-return').click();
  await expect(page.locator('.practice-summary .trial-card-label')).toContainText('MAX level preview');
  await page.locator('.practice-summary-back').click();
  await expect(page.locator('.detail h2')).toHaveText(card.profile.name.en);
  await expect(page.locator('.detail .lvl')).toContainText('Lv.3');await expect(page.locator('.detail .max-badge')).toHaveCount(0);
  await expect(page.locator('.lineup-compare')).toContainText('#2');
  expect(await snapshot(page)).toEqual(before);expect(posted).toEqual([]);
});
test('keeper MAX preview switches to the owned level from the result, with no duplicate MAX option at level ten',async({page,isMobile})=>{
  const {before,posted}=await boot(page,isMobile),card=cardOf('silva')!;if(card.kind!=='keeper')throw Error('Expected keeper');
  await pick(page,card.id,0);
  const skill=()=>page.evaluate(()=>{const s=(window.__pk as unknown as PK).controller.sim;return {id:s.o.keeper.id,skill:s.o.skill?.keeper,seed:s.o.seed,opponent:s.o.shooter.id,runUp:s.runUp,technique:s.technique};});
  const maximum=await skill();
  expect(maximum).toMatchObject({id:card.id,skill:goalieSkill(card,MAX_LEVEL)});
  for(let i=0;i<5;i++){if(i)await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());await finishKick(page);}
  await page.locator('.drill-controls .practice-finish').click();
  await expect(page.locator('.practice-trial-switch')).toHaveText('Test this player · Lv.2');
  await page.locator('.practice-trial-switch').click();
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.2');
  await expect(page.locator('.score.solo b').first()).toHaveText('Test this player');
  expect(await skill()).toEqual({...maximum,skill:goalieSkill(card,2)});
  await page.locator('.pause').click();await page.locator('.team-return').click();
  await expect(page.locator('.detail .lvl')).toContainText('Lv.2');await expect(page.locator('.lineup-compare')).toContainText('GK');
  expect(await snapshot(page)).toEqual(before);expect(posted).toEqual([]);
  // A confirmed later profile update, not the preview, removes the redundant option.
  await page.evaluate(()=>{const {club}=window.__pk as unknown as PK,p=club.getState().profile;club.getState().set({profile:{...p,owned:{...p.owned,silva:10}}});});
  await expect(page.locator('.detail .max-badge')).toHaveText('MAX');
  await expect(page.locator('.card-trial-max')).toHaveCount(0);await expect(page.locator('.card-trial')).toHaveCount(1);
  expect(posted).toEqual([]);
});

test('the result switches directly between five fresh current and MAX trials with identical seeds and rivals',async({page,isMobile})=>{
  const {before,posted}=await boot(page,isMobile),card=cardOf('aoi')!;if(card.kind!=='taker')throw Error('Expected shooter');
  await pick(page,card.id,2);
  const collect=async(level:number)=>{
    const setups=[];
    for(let i=0;i<5;i++){
      if(i)await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());
      const setup=await page.evaluate(()=>{const s=(window.__pk as unknown as PK).controller.sim.o;return {seed:s.seed,rival:s.keeper.id,skill:s.skill?.shooter};});
      expect(setup.skill).toEqual(takerSkill(card,level));setups.push({seed:setup.seed,rival:setup.rival});
      await finishKick(page);
    }
    await page.locator('.drill-controls .practice-finish').click();
    await expect(page.locator('.practice-summary .practice-summary-score b')).toContainText('/5');
    return setups;
  };
  const max=await collect(MAX_LEVEL);
  expect(new Set(max.map(s=>s.seed)).size).toBe(5);
  const switchLevel=page.locator('.practice-trial-switch');
  await expect(switchLevel).toHaveText('Test this player · Lv.3');
  await switchLevel.evaluate(e=>e.scrollIntoView({block:'center'}));
  expect(await switchLevel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.scrollWidth<=e.clientWidth&&r.height>=44;})).toBe(true);
  await switchLevel.click();
  await expect(page.locator('.score .trial-card-label')).toContainText('Lv.3');
  expect(await collect(3)).toEqual(max);
  await expect(switchLevel).toHaveText('MAX level preview · Lv.10');
  await switchLevel.click();
  expect(await page.evaluate(()=>{const s=(window.__pk as unknown as PK).controller.sim.o;return {seed:s.seed,rival:s.keeper.id,skill:s.skill?.shooter};})).toEqual({...max[0],skill:takerSkill(card,MAX_LEVEL)});
  await expect(page.locator('.practice-set-progress')).toHaveText('Kicks 0/5');
  await page.locator('.pause').click();await page.locator('.team-return').click();
  await expect(page.locator('.detail h2')).toHaveText(card.profile.name.en);
  await expect(page.locator('.detail .lvl')).toContainText('Lv.3');
  await expect(page.locator('.lineup-compare')).toContainText('#2');
  expect(await snapshot(page)).toEqual(before);expect(posted).toEqual([]);
});
