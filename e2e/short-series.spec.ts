import {expect,test} from '@playwright/test';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:{sim:KickSim;saveSettings(p:object):void;onResult():void;advance():void;quit():void};store:typeof useGame}

test('a three-kick solo series ends after exactly three and the preference survives restart',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(()=>window.__pk.controller.saveSettings({tutorialDone:true,language:'ja'}));
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:isMobile?'ゴールキーパー':'シューター'}).click();
  const length=page.getByRole('group',{name:'本数'});
  await expect(length.getByRole('button',{name:'10',exact:true})).toHaveAttribute('aria-pressed','true');
  await length.getByRole('button',{name:'3',exact:true}).click();
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.score .side.you .dots i')).toHaveCount(3);
  const play=()=>page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk,s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    if(!s.result)throw Error('Kick did not finish');
    c.onResult();c.advance();
    const g=store.getState();
    return {screen:g.screen,count:g.records.length,kicks:g.result?.you.length??null,total:g.hud.total};
  });
  expect(await play()).toEqual({screen:'play',count:1,kicks:null,total:3});
  expect(await play()).toEqual({screen:'play',count:2,kicks:null,total:3});
  const final=await play();
  expect(final).toMatchObject({screen:'result',count:3,kicks:3});
  await expect(page.locator('.res-solo .res-kicks li')).toHaveCount(3);
  await page.locator('.res-foot .big').click();
  await expect(page.locator('.score .side.you .dots i')).toHaveCount(3);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await page.reload();await expect(page.locator('.title')).toBeVisible();
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({hasText:isMobile?'シューター':'ゴールキーパー'}).click();
  await expect(length.getByRole('button',{name:'3',exact:true})).toHaveAttribute('aria-pressed','true');
});
