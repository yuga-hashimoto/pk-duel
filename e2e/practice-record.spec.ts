import { expect, test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';
interface Pk {
  controller:Pick<GameController,'saveSettings'|'startPractice'|'practiceNext'|'practiceRetry'|'quit'> & {sim:KickSim;onResult():void};
  store:typeof useGame;
}
test('manual drill restores its fresh-kick best, without counting repeated seeds or other speeds',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});store.getState().set({screen:'practice'});
  });
  const record=page.locator('.practice-personal-best');
  await expect(record).toContainText('Fresh-kick best (same drill): 0');
  await page.getByRole('button',{name:'Kick off',exact:true}).click();
  const finish=()=>page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome='saved';c.onResult();c.onResult();
  });
  const next=()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceNext());
  await finish();await expect(record).toContainText('Fresh-kick best (same drill): 1');await expect(record).toContainText('New personal best!');
  await next();await finish();await expect(record).toContainText('Fresh-kick best (same drill): 2');await expect(record).toContainText('New personal best!');
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.practiceRetry());await finish();
  await expect(record).toHaveCount(0);
  await next();await finish();await expect(record).toContainText('Fresh-kick best (same drill): 2');await expect(record).not.toContainText('New personal best!');
  await expect.poll(()=>page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('pk-duel');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try{return await new Promise<number>((resolve,reject)=>{const tx=db.transaction('kv'),r=tx.objectStore('kv').get('settings');r.onsuccess=()=>resolve(r.result?.practiceRecords?.[0]?.best??0);r.onerror=()=>reject(r.error);});}finally{db.close();}
  })).toBe(2);
  await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as Pk;c.quit();store.getState().set({screen:'practice'});});
  await expect(record).toContainText('Fresh-kick best (same drill): 2');
  await page.getByRole('button',{name:'100%',exact:true}).click();
  await expect(record).toContainText('Fresh-kick best (same drill): 0');
  expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(0);
});
