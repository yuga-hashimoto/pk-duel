import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
interface Pk {controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame;club:typeof useClub}

test('card detail shows actual same-level CPU form without assigning older or upgraded kicks to the new level',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const fixture=await page.evaluate(()=>{
    const {controller:c,club,store}=window.__pk as unknown as Pk,p=club.getState().profile,id=p.squad.takers[0]!;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'pro'});
    club.getState().set({profile:{...p,owned:{...p.owned,[id]:3}}});
    const start=()=>c.startMatch({mode:'shooter',difficulty:'pro',opponent:'silva',soloLength:3});
    const finish=(first:'goal'|'saved')=>{
      for(let i=0;i<3;i++){
        const s=c.sim;
        for(let j=0;j<1600&&!s.result;j++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
        if(!s.result)throw Error('Kick did not finish');
        s.result.outcome=i===0?first:'goal';c.onResult();c.advance();
      }
      if(store.getState().screen!=='result')throw Error('Series did not finish');
    };
    start();
    // The first kick has level-three skill even after the player's card is
    // upgraded. A solo series rotates through the squad, so play another
    // series for each subsequent appearance of this selected card.
    club.getState().set({profile:{...p,owned:{...p.owned,[id]:4}}});
    finish('goal');start();finish('goal');start();finish('saved');
    return {id,other:p.squad.takers.slice(1,3).map(id=>({id,level:p.owned[id]??1}))};
  });
  const {id,other}=fixture;
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.map(k=>k.playerCard))).toEqual([
    {id,level:3},...other,{id,level:4},...other,{id,level:4},...other,
  ]);
  await page.locator('.res-foot').getByRole('button',{name:'Quit to title',exact:true}).click();
  await page.locator('.dock button').filter({hasText:'Cards'}).click();
  await page.locator(`.album button:has(img[src*="/${id}.webp"])`).click();
  const card=page.locator('.card-form');
  await expect(card).toContainText('Lv.4');await expect(card).toContainText('Pro');await expect(card).toContainText('Goals 1/2');
  await expect(card).toContainText('50%');
  await card.getByRole('button',{name:'Lv.3',exact:true}).click();
  await expect(card).toContainText('Goals 1/1');await expect(card).toContainText('100%');
  await card.getByRole('button',{name:'Lv.4',exact:true}).click();
  await expect(card).toContainText('Goals 1/2');await expect(card).toContainText('50%');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.saveSettings({difficulty:'world'}));
  await expect(card).toContainText('World');await expect(card).toContainText('Goals 0/0');
  await card.getByRole('button',{name:'Pro',exact:true}).click();
  await expect(card).toContainText('Goals 1/2');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().settings.difficulty)).toBe('world');
});
