import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
type Pk={controller:GameController;store:typeof useGame};
type SimCtl={sim:KickSim;onResult():void};
test('tour personal best counts a completed fresh lap and excludes a faster same-seed retry lap',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const run=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,rc=c as unknown as SimCtl;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startPractice({manualRecord:true,human:'shooter',view:'shooter',shooter:'aoi',keeper:'mizuno',difficulty:'amateur',patch:{feintRate:0},scale:.75,marks:null,gaze:false,targetTour:true});
    const crossing=[{x:-2.5,y:.6},{x:2.5,y:2},{x:2.5,y:.6},{x:-2.5,y:2},{x:0,y:.6},{x:0,y:2}];
    const finish=(point:{x:number;y:number},goal=true)=>{
      const s=rc.sim;for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome=goal?'goal':'saved';s.result.crossing=point;rc.onResult();rc.onResult();
    };
    finish(crossing[0]!,false);c.practiceNext();finish(crossing[0]!,false);c.practiceNext();
    crossing.forEach((point,i)=>{if(i)c.practiceNext();finish(point);});
    const fresh=store.getState().hud.tourRecord;
    c.practiceNext();
    finish(crossing[0]!);c.practiceRetry();finish(crossing[0]!);
    for(const point of crossing.slice(1)){c.practiceNext();finish(point);}
    const retry=store.getState().hud.tourRecord;
    return {fresh,retry,competitive:store.getState().records.length,saved:store.getState().settings.practiceRecords};
  });
  expect(run.fresh).toEqual({best:8,eligible:true,newBest:true});
  expect(run.retry).toEqual({best:8,eligible:false,newBest:false});
  expect(run.competitive).toBe(0);expect(run.saved).toHaveLength(1);expect(run.saved[0]?.best).toBe(8);
  await expect(page.locator('.tour-personal-best')).toContainText('Tour best: 8 kicks');
  await expect(page.locator('.tour-ineligible')).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('pk-duel');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try{return await new Promise<number>((resolve,reject)=>{const tx=db.transaction('kv'),r=tx.objectStore('kv').get('settings');r.onsuccess=()=>resolve(r.result?.practiceRecords?.find((x:{key:string})=>JSON.parse(x.key)[11]==='tour')?.best??0);r.onerror=()=>reject(r.error);});}finally{db.close();}
  })).toBe(8);
});
