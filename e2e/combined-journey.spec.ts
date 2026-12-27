import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';

interface Pk {
  controller:Pick<GameController,'saveSettings'> & {sim:KickSim;onResult():void;advance():void;afterResult(skipped:boolean):void};
  store:typeof useGame;club:typeof useClub;
}

/* Integration-only journey: every component has its own branch tests as well. */
test('quick CPU entry → both roles → recommended exact retry → course map → exit without adding practice stats',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,club}=window.__pk as unknown as Pk;
    c.saveSettings({tutorialDone:true,language:'ja',soloLength:3});club.getState().set({net:'connecting'});
  });
  const quick=page.locator('.title nav > .big');
  await expect(quick).toContainText('CPUと対戦');
  await quick.click();
  await expect(page.locator('.score .cpu')).toBeVisible();
  // A quick SOLO preference must not change a standard penalty shootout.
  await expect(page.locator('.score .side.you .dots i')).toHaveCount(5);
  const result=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    const shots:{seed:number;role:string|null;shooter:string;keeper:string;runUp:string}[]=[];
    for(let n=0;n<30&&store.getState().screen==='play';n++){
      const s=c.sim;
      shots.push({seed:s.o.seed,role:s.o.human,shooter:s.o.shooter.id,keeper:s.o.keeper.id,runUp:s.runUp});
      // A novice who never chooses a kick or dive. No verdict is forced.
      for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      c.onResult();c.advance();
    }
    if(store.getState().screen!=='result')throw Error('Shootout did not finish');
    return {shots,records:store.getState().records.length};
  });
  expect(result.shots.some(s=>s.role==='shooter')).toBe(true);
  expect(result.shots.some(s=>s.role==='keeper')).toBe(true);
  expect(result.records).toBe(result.shots.length);
  const coach=page.locator('.res-coach');
  await expect(coach).toBeVisible();
  const kick=Number((await coach.innerText()).match(/(\d+)本目/)?.[1]);
  expect(Number.isInteger(kick)&&kick>=1&&kick<=result.shots.length).toBe(true);
  const expected=result.shots[kick-1];
  await coach.getByRole('button').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  const practice=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    const setup={seed:s.o.seed,role:s.o.human,shooter:s.o.shooter.id,keeper:s.o.keeper.id,runUp:s.runUp};
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Practice did not finish');
    c.onResult();c.afterResult(false);
    return {setup,records:store.getState().records.length};
  });
  expect(practice.setup).toEqual(expected);
  expect(practice.records).toBe(result.records);
  await page.locator('.course-open').click();
  const map=page.getByRole('dialog',{name:'コース比較'});
  await expect(map).toBeVisible();
  await map.getByRole('button',{name:'閉じる'}).click();
  await page.locator('.pause').click();
  await expect(page.locator('.veil')).toBeVisible();
  await page.locator('.veil').getByRole('button',{name:'タイトルへ'}).click();
  await expect(page.locator('.title')).toBeVisible();
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(result.records);
});
