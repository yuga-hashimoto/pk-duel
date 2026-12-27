import {expect,test} from '@playwright/test';
import type {Scenario} from '../src/app/scenarios';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {
  controller:Pick<GameController,'saveSettings'|'startPractice'|'quit'> & {sim:KickSim;onResult():void};
  store:typeof useGame;
}
test('shooter-placement, keeper-read, and ordinary drills reset their own objectives and counters when switching',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const base:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'mizuno',difficulty:'amateur',patch:{},scale:1,marks:null,gaze:false,choose:true};
  await page.evaluate(s=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en'});c.startPractice(s);
  },{...base,targetZone:5 as const});
  const progress=page.locator('.practice-progress');
  await expect(progress).toContainText('Target hits 0/0');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    s.result.outcome='goal';s.result.crossing={x:2.5,y:2};c.onResult();
  });
  await expect(progress).toContainText('Target hits 1/1');
  await page.evaluate(s=>(window.__pk as unknown as Pk).controller.startPractice(s),{...base,human:'keeper' as const,view:'keeper' as const,readDrill:true});
  await expect(progress).toContainText('Correct reads 0/0');
  await expect(page.locator('.target-drill-aim')).toHaveCount(0);
  expect(await page.evaluate(()=>({target:(window.__pk as unknown as Pk).store.getState().hud.targetDrill,read:(window.__pk as unknown as Pk).store.getState().hud.readDrill}))).toEqual({target:null,read:{result:null}});
  await page.evaluate(s=>(window.__pk as unknown as Pk).controller.startPractice(s),base);
  await expect(progress).toContainText('Goals 0/0');
  expect(await page.evaluate(()=>({target:(window.__pk as unknown as Pk).store.getState().hud.targetDrill,read:(window.__pk as unknown as Pk).store.getState().hud.readDrill,records:(window.__pk as unknown as Pk).store.getState().records.length}))).toEqual({target:null,read:null,records:0});
  const fixed=await page.evaluate(scenario=>{
    const {controller:c,store}=window.__pk as unknown as Pk,out=[];
    for(const technique of ['curl','panenka'] as const)for(const side of [-1,1]){
      c.startPractice({...scenario,human:'keeper',view:'keeper',technique,patch:{punish:5,bait:0}});
      const s=c.sim;let sent=false;
      for(let i=0;i<1600&&!s.result;i++){
        const dive=!sent&&s.phase==='runup'&&s.t> -1.4?{x:side*2.5,y:.6}:null;
        if(dive)sent=true;
        s.step({start:true,look:0,feint:0,shot:null,dive,pending:null});
      }
      if(!s.result||!sent)throw Error('Keeper drill did not finish');
      c.onResult();out.push(s.result.technique);
    }
    return {out,records:store.getState().records.length};
  },base);
  expect(fixed).toEqual({out:['curl','curl','panenka','panenka'],records:0});
});
