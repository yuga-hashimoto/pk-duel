import { expect, test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { useClub } from '../src/app/club';

interface Pk {controller:Pick<GameController,'saveSettings'>;club:typeof useClub}
test('the mobile album finds and ranks acquired players without changing the squad or exposing locked names',async({page,isMobile})=>{
  await page.setViewportSize(isMobile ? {width:320,height:568} : {width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller,club}=window.__pk as unknown as Pk;
    controller.saveSettings({tutorialDone:true,language:'ja'});
    const profile=club.getState().profile,owned={...profile.owned,sato:10,manabu:5};
    club.getState().set({profile:{...profile,owned}});
    return {squad:profile.squad,owned};
  });
  await page.locator('.dock button').filter({hasText:'カード'}).click();
  const filters=page.locator('.album-filters'),cards=page.locator('.album > button');
  await expect(filters).toBeVisible();
  await filters.getByRole('button',{name:'獲得済み',exact:true}).click();
  await expect(cards).toHaveCount(5);
  await filters.getByRole('button',{name:'総合力',exact:true}).click();
  const strengths=await cards.locator('b[data-n]').evaluateAll(nodes=>nodes.map(el=>Number(el.getAttribute('data-n'))));
  expect(strengths).toEqual([...strengths].sort((a,b)=>b-a));
  const search=filters.getByRole('searchbox');
  await search.fill('ＳＡＴＯ');
  await expect(cards).toHaveCount(1);
  await cards.first().click();
  await expect(page.locator('.detail h2')).toHaveText('佐藤 一郎');
  await page.locator('.detail .back').click();
  await expect(search).toHaveValue('ＳＡＴＯ');
  await expect(cards).toHaveCount(1);
  await search.fill('zzz-no-player');
  await expect(cards).toHaveCount(0);
  await expect(filters).toContainText('条件に合う選手がいません');
  await filters.getByRole('button',{name:'未獲得',exact:true}).click();
  await expect(search).toHaveCount(0);
  await expect(page.locator('.album .card:not(.dark)')).toHaveCount(0);
  expect(await cards.count()).toBeGreaterThan(0);
  await filters.getByRole('button',{name:'絞り込みを解除'}).click();
  await page.locator('.panel .tabs button').filter({hasText:'キーパー'}).click();
  await filters.getByRole('button',{name:'獲得済み',exact:true}).click();
  await expect(cards).toHaveCount(1);
  expect(await filters.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  expect(await page.evaluate(()=>{
    const p=(window.__pk as unknown as Pk).club.getState().profile;
    return {squad:p.squad,owned:p.owned};
  })).toEqual(before);
});
