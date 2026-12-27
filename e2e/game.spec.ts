import { expect, test, type Page } from '@playwright/test';

/* Real browser, real events. Input is fired inside the page so that automation latency does not decide the kick. */
interface Sim { t: number; phase: string; runUp: string; result: { outcome: string; target: { x: number } } | null; shooter: { cues: { hipYaw: number } } }
interface Pk { controller: { sim: Sim; hub: { enabled: boolean }; startMatch(c: object): void; saveSettings(s: object): void }; store: { getState(): { records: unknown[]; hud: { runUp: string }; set(p: object): void } } }
declare global { interface Window { __pk: Pk } }

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?seed=7&quality=low'); await page.waitForSelector('.title'); return errors;
}
const live = (page: Page) => page.waitForFunction(() => window.__pk.controller.hub.enabled);
const after = (page: Page, t: number) => page.waitForFunction((v) => window.__pk.controller.sim.phase !== 'ready' && window.__pk.controller.sim.t > v, t, { polling: 'raf' });

test('the first visit teaches one kick and one save; the long course is under practice', async ({ page }) => {
  const errors = await open(page);
  await page.click('.title .big'); await expect(page.locator('.tut small')).toHaveText('1 / 2'); await page.click('.tut .ghost'); await expect(page.locator('.title')).toBeVisible();
  await page.click('.solo-line'); await page.locator('.modes button').filter({ hasText: /チュートリアル|Tutorial/ }).click(); await expect(page.locator('.tut small')).toHaveText('1 / 10');
  await page.click('.tut button[data-primary]'); await expect(page.locator('.tut small')).toHaveText('2 / 10');
  await page.click('.tut .ghost'); await expect(page.locator('.title')).toBeVisible(); expect(errors).toEqual([]);
});

test('shooter: start and flick (or keys); the kick is recorded and survives a reload', async ({ page, isMobile }) => {
  const errors = await open(page);
  await page.click('.solo-line'); await page.locator('.modes button').filter({ hasText: /シューター|Shooter/ }).click(); await page.click('.panel footer .big'); await live(page);
  if (isMobile) {
    await page.evaluate(() => {
      const el = document.getElementById('stage')!, sim = window.__pk.controller.sim, path = [0, 14, 34, 58, 80, 96];
      const ev = (t: string, d: number, at = performance.now()) => {
        const e = new PointerEvent(t, { pointerId: 3, pointerType: 'touch', clientX: 200 + d, clientY: 600 - d, bubbles: true, cancelable: true });
        Object.defineProperty(e, 'timeStamp', { value: at }); el.dispatchEvent(e);
      };
      ev('pointerdown', 0); ev('pointerup', 0);
      // Once the ball is near: the whole flick, 16 ms from point to point as on a 60 Hz touch screen. The finger keeps its
      // own time: at one point per drawn frame, a slow machine would make it so slow that the game takes it for resting.
      const flick = () => {
        if (!(sim.phase === 'runup' && sim.t > -0.5)) { requestAnimationFrame(flick); return; }
        const end = performance.now(), last = path.length - 1;
        path.forEach((d, i) => ev(i ? 'pointermove' : 'pointerdown', d, end - (last - i) * 16)); ev('pointerup', path[last]!, end);
      };
      flick();
    });
  } else {
    await page.keyboard.press('Space'); await page.keyboard.down('ArrowRight'); await after(page, -0.7); await page.keyboard.press('Space', { delay: 120 }); await page.keyboard.up('ArrowRight');
  }
  // The kick takes a number of frames rather than of seconds: half a minute at the two a second of a runner without a graphics card.
  await expect(page.locator('.banner')).toBeVisible({ timeout: 45_000 }); await expect(page.locator('.chips')).toContainText('km/h');
  const count = () => page.evaluate(() => window.__pk.store.getState().records.length);
  await expect.poll(count).toBe(1); expect(await page.evaluate(() => window.__pk.controller.sim.result!.target.x)).toBeGreaterThan(1.5);
  await page.reload(); await page.waitForSelector('.title'); expect(await count()).toBe(1); expect(errors).toEqual([]);
});

test('the pause menu does not start a run-up or buffer a shot', async ({ page, isMobile }) => {
  const errors = await open(page);
  await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'beginner', opponent: 'mizuno' }));
  await live(page);
  await page.click('.pause');
  await expect(page.locator('.veil')).toBeVisible();
  await page.evaluate((mobile) => {
    if (mobile) {
      const stage = document.getElementById('stage')!;
      const send = (type: string, x: number, y: number) => stage.dispatchEvent(new PointerEvent(type, { pointerId: 21, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      send('pointerdown', 160, 580); send('pointermove', 240, 500); send('pointerup', 260, 480);
    } else {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true, cancelable: true }));
    }
  }, isMobile);
  await page.click('.veil [data-primary]');
  await expect(page.locator('.veil')).toHaveCount(0);
  // Let the controller consume any events that were queued while the menu was open.
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve())); });
  expect(await page.evaluate(() => window.__pk.controller.sim.phase)).toBe('ready');
  // A new, deliberate action after resuming must still start the kick.
  if (isMobile) await page.evaluate(() => {
    const stage = document.getElementById('stage')!;
    for (const type of ['pointerdown', 'pointerup']) stage.dispatchEvent(new PointerEvent(type, { pointerId: 22, pointerType: 'touch', clientX: 160, clientY: 580, bubbles: true, cancelable: true }));
  }); else await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__pk.controller.sim.phase !== 'ready');
  expect(errors).toEqual([]);
});

test('the run-up and the kinds of kick can be chosen, and nothing starts by accident', async ({ page, isMobile }) => {
  const errors = await open(page); await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'beginner', opponent: 'mizuno' })); await live(page);
  const runUp = () => page.evaluate(() => [window.__pk.controller.sim.phase, window.__pk.controller.sim.runUp, window.__pk.store.getState().hud.runUp]);
  await page.click('.tools button'); await page.locator('.runlist button').nth(2).click(); await expect(page.locator('.sheet')).toHaveCount(0); expect(await runUp()).toEqual(['ready', 'hop', 'hop']);
  await page.click('.tools button'); await expect(page.locator('.sheet li')).toHaveCount(7); await page.locator('.sheet').click({ position: { x: 8, y: 8 } }); await expect(page.locator('.sheet')).toHaveCount(0); expect((await runUp())[0]).toBe('ready');
  if (!isMobile) { await page.keyboard.press('Digit3'); await expect(page.locator('.kicks [aria-pressed=true] kbd')).toHaveText('3'); }
  expect(errors).toEqual([]);
});

test('one swipe is enough to shoot, wherever it begins', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only'); const errors = await open(page); await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'beginner', opponent: 'mizuno' })); await live(page);
  await page.evaluate(() => { const el = document.querySelector('.tools button')!, r = el.getBoundingClientRect(), ev = (t: string, d: number) => el.dispatchEvent(new PointerEvent(t, { pointerId: 6, pointerType: 'touch', clientX: r.x + 30 + d, clientY: r.y + 20 - d, bubbles: true, cancelable: true })); ev('pointerdown', 0); let i = 0; const tick = () => { i++; ev('pointermove', i * 24); if (i < 5) requestAnimationFrame(tick); else ev('pointerup', 120); }; requestAnimationFrame(tick); });
  await expect(page.locator('.banner')).toBeVisible({ timeout: 15_000 }); expect(await page.evaluate(() => window.__pk.controller.sim.result!.target.x)).toBeGreaterThan(1.5); expect(errors).toEqual([]);
});

test('the ball is on its spot in a match begun straight from the home screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'only a phone held upright shows a player behind the home screen'); const errors = await open(page);
  const ball = () => page.evaluate(() => (window.__pk.controller as unknown as { view: { ball: { visible: boolean } } }).view.ball.visible);
  await page.evaluate(() => window.__pk.controller.saveSettings({ tutorialDone: true })); await expect.poll(ball).toBe(false);
  await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shootout', difficulty: 'beginner', opponent: null })); await live(page);
  expect(await ball()).toBe(true); expect(errors).toEqual([]);
});

test('every screen fits: nothing past the edge, no button under something else', async ({ page }) => {
  const errors = await open(page); await page.waitForTimeout(300); const bad: string[] = []; await page.evaluate(() => window.__pk.controller.saveSettings({ tutorialDone: true })); // from then on the five places are at the bottom
  for (const size of [page.viewportSize()!, { width: 360, height: 640 }, { width: 360, height: 820 }]) {
    await page.setViewportSize(size);
    for (const screen of ['title', 'road', 'solo', 'team', 'shop', 'lobby', 'ranking', 'setup', 'practice', 'stats', 'settings']) {
      await page.evaluate((x) => window.__pk.store.getState().set({ screen: x }), screen); await page.waitForTimeout(150);
      bad.push(...(await page.evaluate((at) => [...document.querySelectorAll<HTMLElement>('#root button, #root input, #root code')].flatMap((e) => {
        e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), name = `${at}: ${e.innerText || e.getAttribute('aria-label') || e.tagName}`;
        return !r.width ? [] : [...(r.left < -1 || r.right > innerWidth + 1 ? [`${name} is cut off`] : []), ...(hit && (hit === e || e.contains(hit)) ? [] : [`${name} is covered`])];
      }), `${size.width}x${size.height} ${screen}`)));
    }
  }
  expect(bad).toEqual([]); expect(errors).toEqual([]);
});

test('keeper: a dive on the visible cue is accepted and judged', async ({ page, isMobile }) => {
  const errors = await open(page);
  await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'keeper', difficulty: 'beginner', opponent: 'aoi' })); await live(page); await after(page, 0);
  if (isMobile) await page.evaluate(() => {
    const el = document.getElementById('stage')!, d = -Math.sign(window.__pk.controller.sim.shooter.cues.hipYaw);
    ['pointerdown', 'pointermove', 'pointermove', 'pointermove'].forEach((t, i) => el.dispatchEvent(new PointerEvent(t, { pointerId: 4, pointerType: 'touch', clientX: 200 + d * i * 25, clientY: 500, bubbles: true, cancelable: true })));
  }); else await page.keyboard.press((await page.evaluate(() => window.__pk.controller.sim.shooter.cues.hipYaw)) > 0 ? 'KeyA' : 'KeyD');
  await expect(page.locator('.banner')).toBeVisible({ timeout: 10_000 }); expect(errors).toEqual([]);
});

test('a change of the resolution never leaves the screen empty for a frame', async ({ page }) => {
  const errors = await open(page); await page.evaluate(() => window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'beginner', opponent: null })); await live(page);
  const weight = async () => (await page.screenshot({ type: 'jpeg', quality: 40 })).length, full = await weight();
  await page.evaluate(() => { const a = (window.__pk.controller as unknown as { view: { adapt: { scale: number; sample(): boolean } } }).view.adapt; let k = 0; a.sample = () => { a.scale = ++k % 2 ? 0.5 : 0.6; return true; }; });
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(100); expect(await weight()).toBeGreaterThan(full * 0.6); } expect(errors).toEqual([]);
});

test('plays a complete CPU series offline after the first visit, including a previously unopened language and saved records', async ({ page, context }) => {
  await open(page); await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.reload(); await page.waitForSelector('.title');
  try {
    await context.setOffline(true); await page.reload(); await expect(page.locator('.title')).toBeVisible({ timeout:20_000 });
    expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
    // A separate lazy language chunk must also be available from the installed cache.
    await page.evaluate(()=>window.__pk.controller.saveSettings({language:'es',tutorialDone:true,soloLength:3,replay:'off'}));
    await expect(page.locator('html')).toHaveAttribute('lang','es');
    await page.evaluate(()=>window.__pk.controller.startMatch({mode:'shooter',difficulty:'amateur',opponent:'mizuno',soloLength:3}));
    await expect(page.locator('.score .side.you .dots i')).toHaveCount(3);
    const series=await page.evaluate(()=>{
      const {controller:c,store}=window.__pk as unknown as {
        controller:{sim:import('../src/core/session').KickSim;onResult():void;advance():void};
        store:typeof import('../src/app/store').useGame;
      };
      const timings:number[]=[];
      for(let kick=0;kick<3;kick++){
        const s=c.sim;
        for(let i=0;i<1600&&!s.result;i++){
          const shot=s.armed&&s.t>=-.13?{technique:'inside' as const,aim:{x:2.5,y:1.5},power:.75,curl:0}:null;
          s.step({start:true,look:0,feint:0,shot,dive:null,pending:null});
        }
        if(!s.result||s.result.timingErrorMs===null)throw Error('Real offline shot did not finish');
        timings.push(s.result.timingErrorMs);c.onResult();c.advance();
      }
      const g=store.getState();return {timings,screen:g.screen,records:g.records.length,kicks:g.result?.you.length};
    });
    expect(series).toMatchObject({screen:'result',records:3,kicks:3});
    expect(series.timings.every(Number.isFinite)).toBe(true);
    // Read only the real IndexedDB record count, waiting for normal asynchronous writes.
    await page.waitForFunction(()=>new Promise<boolean>(resolve=>{
      const request=indexedDB.open('pk-duel');
      request.onerror=()=>resolve(false);
      request.onsuccess=()=>{
        const db=request.result, count=db.transaction('kicks').objectStore('kicks').count();
        count.onsuccess=()=>{db.close();resolve(count.result===3);};
        count.onerror=()=>{db.close();resolve(false);};
      };
    }));
    await page.reload();await expect(page.locator('.title')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang','es');
    expect(await page.evaluate(()=>window.__pk.store.getState().records.length)).toBe(3);
  }finally{await context.setOffline(false);}
});

test('a reaction in a match against the CPU: the player acts it out and the CPU answers', async ({ page }) => {
  const errors = await open(page);
  // Taking the kick: nothing moves until the taker starts, so the body is free however slowly the machine draws.
  await page.evaluate(() => { window.__pk.controller.saveSettings({ tutorialDone: true }); window.__pk.controller.startMatch({ mode: 'shooter', difficulty: 'amateur', opponent: null }); Math.random = () => 0.5; /* the CPU answers */ });
  await page.locator('.stamps button[aria-expanded]').click(); await page.locator('.stamps button').nth(4).click(); await expect(page.locator('.stamps button')).toHaveCount(1);
  await expect(page.locator('.emote.me')).toHaveText('👏'); await expect(page.locator('.emote.them')).toBeAttached();
  // Somebody's body takes it up as soon as nothing can be read from it.
  await page.waitForFunction(() => (window.__pk.controller as unknown as { gestures: ({ w: number } | null)[] }).gestures.some((g) => g && g.w > 0.9), null, { polling: 'raf', timeout: 30_000 });
  expect(errors).toEqual([]);
});
