import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { useGame } from '../src/app/store';

interface MatchPage {
  controller: {
    sim: KickSim; startCup(): void; onResult(): void; advance(): void; practiceNext():void;
    saveSettings(changes: object): void;
  };
  store: typeof useGame;
}

test('a cup final can be shared anonymously and any earlier kick becomes unranked practice', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 800, height: 450 });
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  await page.evaluate(() => { (window.__pk as unknown as MatchPage).controller.saveSettings({ language: 'ja' }); });
  await expect(page.locator('.title h1')).toHaveText('ピケスタ');
  await page.evaluate(() => {
    const {controller:c}=window.__pk as unknown as MatchPage;
    c.saveSettings({cup:{stage:2,best:2,medals:3},language:'ja'});
    c.startCup();
  });
  await expect(page.locator('.score .side.cpu b')).toHaveText('対戦相手');
  const setup = await page.evaluate((keeper) => {
    const { controller: c, store } = window.__pk as unknown as MatchPage;
    // Run the real simulation without waiting for cinematics. Fix only the verdict
    // so this always exercises the medal boundary, regardless of balance changes.
    const shots = [];
    while (store.getState().screen === 'play' && shots.length < 10) {
      const s = c.sim, o = s.o;
      shots.push({ seed: o.seed, shooter: o.shooter.id, keeper: o.keeper.id, skill: o.skill,
        pressure: o.pressure, habits: o.habits, role: o.human, runUp: s.runUp, cfg:o.cfg,foot:o.playerFoot });
      for (let i = 0; i < 1200 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
      s.result!.outcome = o.human === 'shooter' ? 'goal' : 'miss';
      c.onResult(); c.advance();
    }
    const index = shots.findIndex((s) => s.role === (keeper ? 'keeper' : 'shooter'));
    return { index, expected: shots[index],rivals:[shots.find(s=>s.role==='keeper')!.shooter,shots.find(s=>s.role==='shooter')!.keeper] };
  }, isMobile);
  await expect(page.locator('.res-title')).toHaveText('優勝');
  await expect(page.locator('.res-stage')).toContainText('3/3');
  await expect(page.locator('.res-medal')).toContainText('メダル合計 4枚');
  await expect(page.locator('.res-foot .big')).toHaveText('次の大会へ');
  const rivals=page.locator('.res-rivals'),faces=rivals.locator('img');
  await expect(rivals).toBeVisible();await expect(faces).toHaveCount(2);
  expect(await faces.evaluateAll(imgs=>imgs.map(i=>i.getAttribute('data-opponent-card')))).toEqual(setup.rivals);
  await expect.poll(()=>faces.evaluateAll(imgs=>imgs.every(i=>(i as HTMLImageElement).naturalWidth>0))).toBe(true);
  await expect(page.locator('.res-board .res-side').last()).toContainText('対戦相手');
  await expect(page.locator('.res-board .res-side').last()).not.toContainText('AI');
  await expect(page.locator('.res-board .res-side').last()).not.toContainText('CPU');
  const fitsRivals=()=>rivals.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.clientWidth<=el.parentElement!.clientWidth+1);
  expect(await fitsRivals()).toBe(true);
  if(isMobile){
    await page.setViewportSize({width:360,height:800});
    await expect.poll(fitsRivals).toBe(true);
    await page.setViewportSize({width:320,height:568});
  }

  await page.getByRole('button', { name: '結果を共有' }).click();
  await expect(page.locator('.res-preview textarea')).toHaveValue(`ピケスタ  3–0\nあなた  ●●●\n対戦相手  ○○○\n${new URL(page.url()).origin}/?via=share&hl=ja`);
  await page.getByRole('button', { name: '1本ずつ振り返る' }).click();
  await expect(page.locator('.res-review > li')).toHaveCount(6);
  await expect(page.locator('.res-review p').first()).toBeVisible();
  expect(await page.locator('.res-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const reviewed=page.locator('.res-review > li').nth(setup.index);
  const rival=setup.expected?.role==='keeper'?setup.expected.shooter:setup.expected?.keeper;
  await expect(reviewed.locator('[data-review-opponent]')).toHaveAttribute('data-review-opponent',rival!);
  await reviewed.locator('.review-scout').click();
  await expect(reviewed.locator('.opponent-scout')).toHaveAttribute('data-opponent-id',rival!);
  await reviewed.locator('.review-course').click();
  await expect(reviewed.locator('.opponent-scout')).toHaveCount(0);
  const map=reviewed.locator('.review-course-map');
  await expect(map.locator('.course-pitch')).toBeVisible();
  await expect(map.locator('.course-legend > div')).toHaveCount(3);
  expect(await page.locator('.res-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await reviewed.locator('.review-retry').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  const actual = await page.evaluate(() => {
    const { controller: c, store } = window.__pk as unknown as MatchPage;
    const s = c.sim, o = s.o;
    for (let i = 0; i < 1200 && !s.result; i++) s.step({ start: true, look: 0, feint: 0, shot: null, dive: null, pending: null });
    c.onResult();
    return { setup: { seed: o.seed, shooter: o.shooter.id, keeper: o.keeper.id, skill: o.skill,
      pressure: o.pressure, habits: o.habits, role: o.human, runUp: s.runUp, cfg:o.cfg,foot:o.playerFoot },
      cup: store.getState().settings.cup, records: store.getState().records.length };
  });
  expect(actual).toEqual({ setup: setup.expected, cup: { stage: 0, best: 3, medals: 4 }, records: 0 });
  const fresh=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as MatchPage;
    c.practiceNext();
    const o=c.sim.o;
    return {seed:o.seed,shooter:o.shooter.id,keeper:o.keeper.id,skill:o.skill,pressure:o.pressure,habits:o.habits,role:o.human,cfg:o.cfg,foot:o.playerFoot,records:store.getState().records.length};
  });
  const {seed,runUp,...conditions}=setup.expected!;
  void runUp;
  expect(fresh.seed).not.toBe(seed);
  expect(fresh).toMatchObject({...conditions,records:0});
  await page.locator('.pause').click();
  await page.locator('.veil .result-return').click();
  await expect(page.locator('.res-title')).toHaveText('優勝');
  await expect(page.locator('.res-medal')).toContainText('メダル合計 4枚');
  await page.getByRole('button',{name:'1本ずつ振り返る'}).click();
  await expect(page.locator('.res-review > li')).toHaveCount(6);
  await page.locator('.res-review > li').nth((setup.index+1)%6).locator('.review-retry').click();
  await expect(page.locator('.score.solo')).toContainText('練習');
  expect(await page.evaluate(()=>(window.__pk as unknown as MatchPage).store.getState().settings.cup)).toEqual({stage:0,best:3,medals:4});

});
