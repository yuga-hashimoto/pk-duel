import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {KickSim} from '../src/core/session';
import {DEFAULT_PRACTICE} from '../src/storage/practiceSetup';
import {scenarioForPractice} from '../src/app/practiceScenario';
import {keyForPractice} from '../src/app/practiceRecord';
import {STARTERS} from '../src/core/cards';
interface Pk{controller:Pick<GameController,'saveSettings'|'quit'> & {sim:KickSim;flow:{recordKey:string|null}};store:typeof useGame;club:typeof useClub}

test('practice follows the striker card and reopens older foot-specific bests without changing the current drill',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const squad={...STARTERS,takers:['rabi',...STARTERS.takers.slice(1)]};
  const practice={...DEFAULT_PRACTICE,role:'shooter' as const,opponents:{...DEFAULT_PRACTICE.opponents,shooter:'silva'}};
  const scenario=scenarioForPractice(practice);
  const oldKey=keyForPractice(scenario,'rabi','silva','right','auto')!,newKey=keyForPractice(scenario,'rabi','silva','left','auto')!;
  const records=[{key:oldKey,best:9},{key:newKey,best:3}];
  await page.evaluate(({squad,practice,records})=>{
    const {controller:c,store,club}=window.__pk as unknown as Pk,p=club.getState().profile;
    club.getState().set({profile:{...p,squad,owned:{...p.owned,rabi:1}}});
    c.saveSettings({language:'en',tutorialDone:true,foot:'right',aid:'auto',practice,practiceRecords:records});
    store.getState().set({screen:'practice'});
  },{squad,practice,records});
  await expect(page.locator('.practice-personal-best')).toHaveText('Fresh-kick best (same drill): 3');
  await page.getByRole('button',{name:'Kick off',exact:true}).click();
  const current=()=>page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;return {foot:c.sim.o.playerFoot,key:c.flow.recordKey,setting:store.getState().settings.foot};});
  await expect.poll(current).toEqual({foot:'left',key:newKey,setting:'right'});
  await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;c.quit();store.getState().set({screen:'stats',statsRole:'shooter'});});
  const old=page.locator('.practice-history-row').filter({hasText:'Fresh-kick best (same drill): 9'});
  await expect(old.getByRole('button',{name:'Try this drill'})).toBeEnabled();
  await old.getByRole('button',{name:'Try this drill'}).click();
  await expect.poll(current).toEqual({foot:'right',key:oldKey,setting:'right'});
  await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;c.quit();store.getState().set({screen:'practice'});});
  await expect(page.locator('.practice-personal-best')).toHaveText('Fresh-kick best (same drill): 3');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().settings.practiceRecords)).toEqual(records);
});
