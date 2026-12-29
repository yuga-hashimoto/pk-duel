import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface DailyPage { controller:{sim:KickSim;onResult():void;advance():void};store:typeof useGame }
test('the offline daily challenge has five deterministic kicks, a local best and no normal records',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  const startTime = new Date(isMobile ? '2026-12-28T00:00:00Z' : '2026-12-27T00:00:00Z');
  await page.clock.setFixedTime(startTime);
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  // A short solo preference must never shorten the shared daily challenge.
  await page.evaluate(()=>window.__pk.controller.saveSettings({soloLength:3}));
  await page.locator('.solo-line').click();
  const entry=page.locator('.daily-entry'), week=page.locator('.daily-week');
  await expect(week.locator('li')).toHaveCount(7);
  await expect(week.locator('[data-today=true]')).toHaveAttribute('data-complete','false');
  expect(await week.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await expect(entry).toContainText(/デイリーPKチャレンジ|Daily PK challenge/);
  await expect(entry.locator('[data-daily-reset]')).toContainText('15:00');
  expect(await entry.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const scout=page.locator('.daily-scout');
  await entry.focus();await page.keyboard.press('ArrowDown');
  await expect(scout.locator('summary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(scout.locator('li')).toHaveCount(5);
  await expect(scout.locator('li').first()).toBeVisible();
  expect(await scout.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const preview=await scout.locator('li').evaluateAll(rows=>rows.map(row=>(row as HTMLElement).dataset.rival));
  await scout.locator('summary').click();
  await entry.click();
  await expect(page.locator('.score .dots i')).toHaveCount(5);
  const play=async(wins:number)=>page.evaluate(n=>{
    const {controller:c,store}=window.__pk as unknown as DailyPage;
    const setups=[];
    while(store.getState().screen==='play'&&setups.length<6){
      const s=c.sim,o=s.o,win=setups.length<n;
      setups.push({seed:o.seed,human:o.human,keeper:o.keeper.id,shooter:o.shooter.id,skill:o.skill,habits:o.habits});
      for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      // Simulate the real kick, then choose a stable verdict to test the daily score boundary.
      s.result!.outcome=o.human==='keeper'?(win?(setups.length===1?'miss':'saved'):'goal'):(win?'goal':'saved');
      c.onResult();c.advance();
    }
    const g=store.getState();
    return {setups,records:g.records.length,best:g.settings.daily.best,result:g.result?.daily,score:g.result?.you.filter(Boolean).length,history:g.settings.dailyHistory,streak:g.settings.dailyStreak};
  },wins);
  const first=await play(3);
  expect(first.setups.length).toBe(5); expect(first.records).toBe(0);
  expect(preview).toEqual(first.setups.map(s=>s.human==='shooter'?s.keeper:s.shooter));
  expect(first.best).toBe(3);expect(first.score).toBe(3);
  const day=first.result!.day; expect(first.history).toEqual([{day,best:3}]);expect(first.streak).toEqual({day,current:1,best:1});
  await expect(page.locator('.res-stage')).toContainText(/デイリーPKチャレンジ|Daily PK challenge/);
  await expect(page.locator('.res-medal')).toContainText('3/5');
  await expect(page.locator('.daily-result-streak')).toContainText('1');
  await page.locator('.res-foot .big').click();
  const second=await play(1);
  expect(second.setups).toEqual(first.setups);expect(second.records).toBe(0);
  expect(second.best).toBe(3);expect(second.score).toBe(1);expect(second.history).toEqual(first.history);expect(second.streak).toEqual(first.streak);
  await expect(page.locator('.res-medal')).toContainText('3/5');
  await expect(page.locator('.daily-result-streak')).toContainText('1');
  await page.getByRole('button',{name:/結果を共有|Share score/,exact:true}).first().click();
  const share=page.locator('.res-preview textarea');
  const date=startTime.toISOString().slice(0,10);
  await expect(share).toHaveValue(/1\/5/);
  expect(await share.inputValue()).toContain(date);
  expect(await share.inputValue()).toContain('●○○○○');
  expect(await share.inputValue()).not.toContain('3/5');
  expect(await share.inputValue()).toMatch(first.setups[0]!.human==='keeper'?/失点なし|No-goal kicks/:/ゴール|Goals/);
  const image=page.locator('.score-image img');await expect(image).toBeVisible();
  const png=await image.evaluate(async(el:HTMLImageElement)=>{
    const blob=await fetch(el.src).then(r=>r.blob()),bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);
    const pixel=(x:number)=>Array.from(ctx.getImageData(x,774,1,1).data);bitmap.close();
    return {width:canvas.width,height:canvas.height,type:blob.type,first:pixel(180),second:pixel(360)};
  });
  expect(png).toEqual({width:1080,height:1080,type:'image/png',first:[213,255,66,255],second:[20,35,57,255]});
  expect(await page.locator('.res-preview').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:/画像を保存|Save image/,exact:true}).click();
  const file=await download;expect(file.suggestedFilename()).toBe(`pk-daily-${date}.png`);expect(await file.failure()).toBeNull();

  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await expect(entry).toContainText('3/5');
  await expect(week.locator('[data-today=true] b')).toHaveText('3/5');
  await expect(week.locator('.daily-streak [data-current]')).toContainText('1');
  // A new JST day rolls the calendar forward, but keeps the previous day's best.
  await page.clock.setFixedTime(new Date(startTime.getTime()+86_400_000));
  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await expect(week.locator(`[data-day="${day}"] b`)).toHaveText('3/5');
  await expect(week.locator('[data-today=true] b')).toHaveText('–');
  await expect(week.locator('[data-today=true]')).toHaveAttribute('data-complete','false');
  await entry.click();
  const third=await play(0);
  expect(third.history).toEqual([{day,best:3},{day:day+1,best:0}]);expect(third.streak).toEqual({day:day+1,current:2,best:2});
  expect(third.records).toBe(0);expect(third.score).toBe(0);
  await expect(page.locator('.daily-result-streak')).toContainText('2');
  await page.reload();await page.waitForSelector('.title');await page.locator('.solo-line').click();
  await expect(week.locator('[data-today=true] b')).toHaveText('0/5');
  await expect(week.locator('[data-today=true]')).toHaveAttribute('data-complete','true');
  await expect(week.locator('[data-complete=true]')).toHaveCount(2);
  await expect(week.locator('.daily-streak [data-current]')).toContainText('2');
  await expect(week.locator('.daily-streak [data-best]')).toContainText('2');
  await expect(week.locator(`[data-day="${day}"] b`)).toHaveText('3/5');
  // Returning players can start the same five-kick daily directly from home.
  await page.locator('.panel header .back').click();
  await expect(page.locator('.daily-home')).toHaveCount(0);
  await page.evaluate(()=>window.__pk.controller.saveSettings({tutorialDone:true}));
  const homeDaily=page.locator('.daily-home');
  await expect(homeDaily).toContainText('0/5');
  expect(await homeDaily.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await homeDaily.click();
  await expect(page.locator('.score .dots i')).toHaveCount(5);
});

test('past daily entries replay the original five conditions without changing history or streak',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  const now=new Date('2026-12-28T00:00:00Z');
  await page.clock.setFixedTime(now);
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  const today=Math.floor((now.getTime()+9*3600*1000)/86400000),past=today-1;
  await page.evaluate(({today,past})=>window.__pk.controller.saveSettings({language:'en',tutorialDone:true,daily:{day:today,best:2},dailyHistory:[{day:past,best:1},{day:today,best:2}],dailyStreak:{day:today,current:2,best:2}}),{today,past});
  await page.locator('.solo-line').click();
  const week=page.locator('.daily-week');
  await expect(week.locator('.daily-archive')).toHaveCount(6);
  expect(await week.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await week.locator(`[data-day="${past}"] .daily-archive`).click();
  await expect(page.locator('.score .meta')).toContainText('Past PK (practice)');
  const played=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as DailyPage,setups=[];
    while(store.getState().screen==='play'&&setups.length<6){
      const s=c.sim,o=s.o;
      setups.push({seed:o.seed,human:o.human});
      for(let i=0;i<1200&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if(!s.result)throw Error('Kick did not finish');
      s.result.outcome=o.human==='keeper'?'saved':'goal';
      c.onResult();c.advance();
    }
    const g=store.getState();
    return {setups,records:g.records.length,daily:g.settings.daily,history:g.settings.dailyHistory,streak:g.settings.dailyStreak,result:g.result?.daily};
  });
  expect(played.setups).toEqual(Array.from({length:5},(_,i)=>({seed:(Math.imul(past,0x9e3779b1)^Math.imul(i+1,0x85ebca6b))>>>0,human:past%2===0?'shooter':'keeper'})));
  expect(played.result).toEqual({day:past,best:5,archive:true});
  expect(played.daily).toEqual({day:today,best:2});expect(played.history).toEqual([{day:past,best:1},{day:today,best:2}]);
  expect(played.streak).toEqual({day:today,current:2,best:2});expect(played.records).toBe(0);
  await expect(page.locator('.res-stage')).toContainText('Past PK (practice)');
  await expect(page.locator('.daily-archive-result')).toBeVisible();
  await expect(page.locator('.daily-archive-best')).toHaveText('Best score: 1/5');
  await expect(page.locator('.res-solo .tally')).toHaveText('5/5');
  await expect(page.locator('.daily-result-streak')).toHaveCount(0);
  // A past attempt is practice, but it can still be sent as a challenge.
  await page.getByRole('button',{name:'Share score',exact:true}).click();
  await expect(page.locator('.res-preview textarea')).toHaveValue(new RegExp(`\\?via=dare&daily=${past}-5$`));
  await page.locator('.res-foot .big').click();
  expect(await page.evaluate(()=>(window.__pk as unknown as DailyPage).controller.sim.o.seed)).toBe(played.setups[0]!.seed);
});
