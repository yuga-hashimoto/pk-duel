import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {KickSim,Input} from '../src/core/session';

interface SimController {sim:KickSim;react():void;onResult():void;afterResult(skipped:boolean):void;advance():void;view:{kickFx:string}}
interface PK {controller:GameController;store:typeof useGame}
async function boot(page:Page,isMobile:boolean){
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{const {controller:c}=window.__pk as unknown as PK;c.saveSettings({language:'en',tutorialDone:true});});
}

test('only an actual side-foot release activates the specialist signature effect and result label',async({page,isMobile})=>{
  await boot(page,isMobile);
  await page.evaluate(()=>{const {controller:c,store}=window.__pk as unknown as PK;store.getState().set({screen:'team'});c.startCardTrial('tsurugi');});
  for(const accepted of [false,true]){
    if(accepted)await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());
    const result=await page.evaluate(accepted=>{
      const {controller:c,store}=window.__pk as unknown as PK,r=c as unknown as SimController,s=r.sim;
      let observed:{signature:boolean;fx:string;released:boolean}|null=null;
      for(let i=0;i<1600&&!s.result;i++){
        const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
        if(accepted&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.4,y:1},power:.8,curl:0};
        s.step(input);
        if(s.events.some(e=>e.type==='kick')){
          r.react();
          observed={signature:store.getState().hud.signature,fx:r.view.kickFx,released:s.releaseAnalysis!==null};
        }
      }
      if(!s.result||!observed)throw Error('No strike observed');
      r.onResult();r.afterResult(false);
      return {observed,technique:s.result.technique};
    },accepted);
    expect(result.technique).toBe('inside');
    expect(result.observed).toEqual({signature:accepted,fx:accepted?'petals':'none',released:accepted});
    await expect(page.locator('.banner .sig')).toHaveCount(accepted?1:0);
    await expect(page.locator('.banner .chips')).toContainText(accepted?'Side-foot':'No release recorded');
    if(!accepted)await expect(page.locator('.banner .chips')).not.toContainText('Side-foot');
  }
});

test('completed match and saved history label a missed release without inventing a side-foot attempt',async({page,isMobile})=>{
  await boot(page,isMobile);
  const records=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as PK,r=c as unknown as SimController;
    c.startMatch({mode:'shooter',difficulty:'beginner',opponent:'silva',soloLength:3});
    for(let n=0;n<3;n++){
      const s=r.sim;
      for(let i=0;i<1600&&!s.result;i++){
        const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
        if(n>0&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:2.4,y:1},power:.8,curl:0};
        s.step(input);
      }
      if(!s.result)throw Error('Kick did not finish');
      r.onResult();r.advance();
    }
    return store.getState().records;
  });
  expect(records).toHaveLength(3);
  expect(records[0]).toMatchObject({technique:'inside',releaseGrade:'none'});
  expect(records[1]?.releaseGrade).not.toBe('none');
  await page.locator('.res-actions').getByRole('button',{name:'Review each kick',exact:true}).click();
  const rows=page.locator('.res-review > li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('small').first()).toContainText('No release recorded');
  await expect(rows.nth(0).locator('small').first()).not.toContainText('Side-foot');
  await expect(rows.nth(1).locator('small').first()).toContainText('Side-foot');
  await page.locator('.res-foot').getByRole('button',{name:'Records',exact:true}).click();
  await page.locator('.tabs').getByRole('button',{name:'Shooter',exact:true}).click();
  const history=page.locator('.recent-kick-history');
  await history.locator('.recent-kick-toggle').click();
  await expect(history.locator('.recent-kick-detail p.note').first()).toContainText('Side-foot');
  await history.locator('input[type=range]').focus();await page.keyboard.press('Home');
  await expect(history.locator('.recent-kick-detail p.note').first()).toContainText('No release recorded');
  await expect(history.locator('.recent-kick-detail p.note').first()).not.toContainText('Side-foot');
  await expect(history.locator('svg [data-kind=aim]')).toHaveCount(0);
  expect(await page.evaluate(()=>(window.__pk as unknown as PK).store.getState().records)).toEqual(records);
});
