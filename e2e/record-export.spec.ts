import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';
interface Pk {controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}

test('the records screen locally exports ordinary CPU kick data as a CSV file',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    c.startMatch({mode:'shooter',difficulty:'pro',opponent:'silva',soloLength:3});
    for(let i=0;i<3;i++){
      const s=c.sim;
      for(let j=0;j<1600&&!s.result;j++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome=i===0?'goal':'saved';c.onResult();c.advance();
    }
    // Verify browser download without opening a native share sheet in CI.
    Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});
  });
  await page.locator('.res-foot').getByRole('button',{name:'Records',exact:true}).click();
  const pro=page.locator('.difficulty-report [data-difficulty="pro"]');
  await expect(pro).toContainText('Goals 1/3');
  await expect(pro.locator('[data-reaction-samples]')).toHaveAttribute('data-reaction-samples','0');
  await expect(page.locator('.difficulty-report [data-difficulty="beginner"]')).toContainText('Goals 0/0');
  expect(await page.locator('.difficulty-report').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export records as CSV',exact:true}).click();
  const file=await download;expect(file.suggestedFilename()).toBe('pk-records.csv');
  const stream=await file.createReadStream();if(!stream)throw Error('CSV not available');
  const parts:Buffer[]=[];for await(const part of stream)parts.push(Buffer.from(part));
  const content=Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/,'').trimEnd().split('\r\n');
  expect(content).toHaveLength(4);expect(content[0]).toContain('opponent_id,player_id,player_level,success,outcome');
  expect(content[1]).toContain('"shooter","shooter","pro","silva"');
  expect(content.join('\n')).not.toContain('token');
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records.length)).toBe(3);
});

test('practice best history filters by level and pace before pagination without losing records',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    const practiceRecords=Array.from({length:6},(_,i)=>({key:JSON.stringify([1,'shooter','draven','silva',i<4?'amateur':'pro',i===5?.5:1,null,false,0,null,null,i,'right','auto']),best:i+1}));
    c.saveSettings({language:'en',tutorialDone:true,practiceRecords});
    store.getState().set({screen:'stats',statsRole:'shooter'});
  });
  const history=page.locator('.practice-history');
  await expect(history.locator('.practice-history-row')).toHaveCount(4);
  await history.getByRole('button',{name:'Show more',exact:true}).click();
  await expect(history.locator('.practice-history-row')).toHaveCount(6);
  await history.locator('summary').click();
  await history.locator('[data-history-filter="difficulty"]').getByRole('button',{name:'Pro',exact:true}).click();
  await expect(history.locator('.practice-history-row')).toHaveCount(2);
  await history.locator('[data-history-filter="pace"]').getByRole('button',{name:'50%',exact:true}).click();
  await expect(history.locator('.practice-history-row')).toHaveCount(1);
  expect(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await history.locator('.practice-history-reset').click();
  await expect(history.locator('.practice-history-row')).toHaveCount(4);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().settings.practiceRecords.length)).toBe(6);
});
