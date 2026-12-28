import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {Duel,useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {PlayerInfo} from '../src/core/duel/protocol';
interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
async function boot(page:Page,isMobile:boolean,phase:'versus'|'over'){
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(phase=>{
    const {controller,store,club}=window.__pk as unknown as PK;
    controller.saveSettings({language:'en',tutorialDone:true});
    const p={...club.getState().profile,coins:20000,rookie:0,rating:1252};
    club.getState().set({profile:p});
    const a:PlayerInfo={id:'p1',name:'Penalty Kickers',rating:1252,squad:p.squad,levels:p.owned};
    const b:PlayerInfo={...a,id:'p2',name:'International FC United'};
    const d:Duel={phase,mode:'ranked',code:null,why:null,away:false,broken:false,tableClosed:false,
      match:{k:'match',seat:0,players:[a,b],cpu:null,friendly:false,stake:1000,now:Date.now()},again:null,
      result:phase==='over'?{won:true,reason:'score',reward:{coins:1400,rating:1252,delta:8,streak:3,bonus:400,card:{id:'sato',level:2,coins:0,isNew:false},rookie:null,piggy:5}}:null};
    store.getState().set({screen:phase==='over'?'result':'play',lang:'en',duel:d,emotes:[null,null]});
    store.getState().patchHud({you:[true,true,true,false,true,true],cpu:[true,false,true,true,true,false]});
    document.documentElement.style.setProperty('--safe-area-inset-top','12px');
    document.documentElement.style.setProperty('--safe-area-inset-bottom','12px');
  },phase);
}
async function state(page:Page,patch:Partial<Duel>){
  await page.evaluate(patch=>{const {store}=window.__pk as unknown as PK;store.getState().set({duel:{...store.getState().duel!,...patch}});},patch);
}
test('result rematch waits for server confirmation and the player can always leave a disconnected table',async({page,isMobile})=>{
  await boot(page,isMobile,'over');
  const result=page.locator('.duel-result'),primary=result.locator('.res-foot > .big'),chat=result.locator('.quick-trigger');
  await expect(primary).toContainText('Play again');await expect(primary).toBeDisabled();
  await expect(result.getByRole('button',{name:'New opponent',exact:true})).toBeEnabled();
  await chat.click();await expect(result.locator('.quick-presets button')).toHaveText(['Good game!']);
  await state(page,{again:{open:true,wants:[false,false]}});
  await expect(primary).toBeEnabled();await expect(result.locator('.quick-presets button')).toHaveText(['Good game!','Let’s play again!']);
  await state(page,{broken:true});
  await expect(primary).toContainText('New opponent');await expect(primary).toBeEnabled();await expect(chat).toBeDisabled();
  await expect(result.locator('.quick-popover')).toHaveCount(0);await expect(result.locator('.duel-result-connection')).toHaveText('Reconnecting');
  expect(await result.evaluate(el=>{
    const footer=el.querySelector('.res-foot')!.getBoundingClientRect(),title=el.querySelector('.res-title')!.getBoundingClientRect();
    const message=el.querySelector('.duel-result-connection')!.getBoundingClientRect(),button=el.querySelector('.res-foot > .big')!.getBoundingClientRect();
    return footer.top>title.bottom&&message.top>=footer.top&&message.bottom<=button.top&&button.bottom<=innerHeight&&footer.bottom<=innerHeight+1;
  })).toBe(true);
  await state(page,{broken:false});
  await expect(primary).toBeEnabled();await expect(primary).toContainText('Play again');
  await expect(chat).toBeEnabled();await expect(chat).toHaveAttribute('aria-expanded','false');
  await state(page,{tableClosed:true,again:{open:false,wants:[false,false]}});
  await expect(primary).toContainText('New opponent');await expect(chat).toBeDisabled();
  await expect(result.locator('.quick-popover')).toHaveCount(0);
  await expect(result).not.toContainText('Your opponent has left');
});

test('versus screen gives a truthful reason while chat is disabled and keeps both teams visible',async({page,isMobile})=>{
  await boot(page,isMobile,'versus');
  const versus=page.locator('.versus'),indicator=versus.locator('.versus-connection');
  const hello=versus.getByRole('button',{name:'Good luck!',exact:true});
  await expect(hello).toBeEnabled();await expect(indicator).toHaveCount(0);
  await state(page,{broken:true});await expect(hello).toBeDisabled();await expect(indicator).toHaveText('Reconnecting');
  await expect(versus.locator('.card')).toHaveCount(12);
  expect(await versus.evaluate(el=>{
    const r=el.getBoundingClientRect(),c=el.querySelector('.versus-center')!.getBoundingClientRect(),notice=el.querySelector('.versus-connection')!.getBoundingClientRect();
    return c.top>=r.top&&c.bottom<=r.bottom+1&&notice.left>=0&&notice.right<=innerWidth+1&&notice.top>=c.top&&notice.bottom<=c.bottom;
  })).toBe(true);
  await state(page,{broken:false,away:true});
  await expect(indicator).toHaveText('Waiting for your opponent');await expect(hello).toBeDisabled();
  await state(page,{away:false});await expect(indicator).toHaveCount(0);await expect(hello).toBeEnabled();
});
