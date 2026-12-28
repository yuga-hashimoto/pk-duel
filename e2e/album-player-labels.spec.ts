import {expect,test} from '@playwright/test';
import {cardOf,MAX_LEVEL,strengthOf} from '../src/core/cards';
import type {GameController} from '../src/app/controller';
import type {useClub} from '../src/app/club';

interface Pk {controller:Pick<GameController,'saveSettings'>;club:typeof useClub}
test('owned album names and actual styles are readable while the locked silhouette stays anonymous',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as Pk;
    controller.saveSettings({language:'ja',tutorialDone:true});
    const p=club.getState().profile;
    club.getState().set({profile:{...p,owned:{...p.owned,sofia_vale:10,mina_kisaragi:1,silva:2}}});
    return club.getState().profile;
  });
  await page.locator('.dock button').filter({hasText:'カード'}).click();
  const filters=page.locator('.album-filters'),entry=(id:string)=>page.locator(`.album button:has(img[src*="/${id}.webp"])`);
  const expected={sofia_vale:{ja:['アウト','ラボーナ'],en:['Outside','Rabona']},mina_kisaragi:{ja:['地を這う','ヒールキック'],en:['Low drive','Backheel']}} as const;
  const check=async(lang:'ja'|'en',id:keyof typeof expected)=>{
    const c=cardOf(id)!;if(c.kind!=='taker')throw Error('Expected taker');
    const b=entry(id),level=before.owned[id]!;
    await expect(b.locator('.album-player-name')).toHaveText(c.profile.name[lang]);
    await expect(b.locator('.album-signature')).toContainText(expected[id][lang][0]);
    await expect(b.locator('.album-form')).toHaveText(expected[id][lang][1]);
    await expect(b).toHaveAccessibleName(new RegExp(c.profile.name[lang]));
    await expect(b.locator('.metal>b')).toHaveAttribute('data-n',String(strengthOf(c,level)));
    await expect(b.locator('.max-badge')).toHaveCount(level===MAX_LEVEL?1:0);
  };
  await filters.getByRole('button',{name:'獲得済み',exact:true}).click();
  await check('ja','sofia_vale');await check('ja','mina_kisaragi');
  const fits=()=>page.locator('.album > button').evaluateAll(es=>es.every(e=>{
    const b=e as HTMLElement,c=b.querySelector<HTMLElement>('.album-caption'),r=b.getBoundingClientRect(),card=b.querySelector<HTMLElement>('.card')!.getBoundingClientRect();
    return r.left>=0&&r.right<=innerWidth+1&&b.scrollWidth<=b.clientWidth+1&&(!c||c.scrollWidth<=c.clientWidth+1)&&Math.abs(card.height/card.width-1.4)<.03;
  }));
  expect(await fits()).toBe(true);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.saveSettings({language:'en'}));
  await check('en','sofia_vale');await check('en','mina_kisaragi');expect(await fits()).toBe(true);
  await entry('sofia_vale').click();
  await expect(page.locator('.detail h2')).toHaveText(cardOf('sofia_vale')!.profile.name.en);
  await expect(page.locator('.detail .skill')).toContainText('Rabona');
  await page.locator('.detail > .back').click();
  await filters.getByRole('button',{name:'Not signed',exact:true}).click();
  const locked=page.locator('.album button:has(.card.dark)');
  expect(await locked.count()).toBeGreaterThan(0);
  await expect(locked.first()).toHaveAccessibleName('???');
  await expect(page.locator('.album-caption')).toHaveCount(0);expect(await fits()).toBe(true);
  await page.locator('.panel .tabs button').filter({hasText:'Keepers'}).click();
  await filters.getByRole('button',{name:'Signed',exact:true}).click();
  await expect(entry('silva').locator('.album-player-name')).toHaveText(cardOf('silva')!.profile.name.en);
  await expect(page.locator('.album-signature,.album-form')).toHaveCount(0);expect(await fits()).toBe(true);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).club.getState().profile)).toEqual(before);
});
