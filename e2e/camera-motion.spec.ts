import { expect, test, type Page } from '@playwright/test';

interface CameraView {
  frame(shot: { roll?: number }, ball: unknown, dt: number, options: { hand: number }): void;
  shake(n: number): void;
  shakeAmt: number;
  lastMotion?: { hand: number; roll: number; shake: number };
}
interface Pk {
  view: CameraView;
  controller: { saveSettings(s: object): void; stageT:number; startMatch(cfg:object):void };
  store: { getState(): { settings: { shake: 'auto' | boolean } } };
}
const preference = (page: Page) => page.evaluate(() => (window.__pk as unknown as Pk).store.getState().settings.shake);
const motion = (page: Page) => page.evaluate(() => (window.__pk as unknown as Pk).view.lastMotion);
async function watchMotion(page: Page) {
  await page.evaluate(() => {
    const { view } = window.__pk as unknown as Pk, frame = view.frame.bind(view);
    view.frame = (shot, ball, dt, options) => {
      view.lastMotion = { hand: options.hand, roll: shot.roll ?? 0, shake: view.shakeAmt };
      frame(shot, ball, dt, options);
    };
  });
}

test('auto camera shake follows live reduced-motion preference and clears leftover shake', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?offline&quality=low&seed=7');
  await page.waitForSelector('.title');
  expect(await preference(page)).toBe('auto');
  await watchMotion(page);
  // The title is still under reduced motion; resize to request a new frame.
  const size=page.viewportSize()!;await page.setViewportSize({width:size.width+1,height:size.height});
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  const stageTime=()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.stageT);
  const still=await stageTime();await page.waitForTimeout(250);expect(await stageTime()).toBe(still);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  // Simulate a previous impact immediately before the OS preference changes.
  await page.evaluate(() => (window.__pk as unknown as Pk).view.shake(.03));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  expect(await preference(page)).toBe('auto');
  // Decorative resting never disables actual game progression.
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.startMatch({mode:'shooter',difficulty:'pro',opponent:null,soloLength:3}));
  await expect(page.locator('.pause')).toBeVisible();
  const played=await stageTime();
  await expect.poll(stageTime).not.toBe(played);
  expect(errors).toEqual([]);
});

test('manual camera shake choices persist and auto can be restored from the settings screen', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?offline&quality=low&seed=11');
  await page.waitForSelector('.title');
  await page.evaluate(() => (window.__pk as unknown as Pk).controller.saveSettings({ language: 'en', tutorialDone: true }));
  await page.locator('.title header .back').click();
  const choice = page.getByRole('group', { name: 'Camera shake', exact: true });
  const button = (label: string) => choice.getByRole('button', { name: label, exact: true });
  await expect(button('Auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.panel')).toContainText('Auto follows your device');
  // Observe the preference-induced redraw rather than requiring an animated background.
  await watchMotion(page);
  await button('On').click();
  expect(await preference(page)).toBe(true);
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  await page.reload();
  await page.waitForSelector('.title');
  expect(await preference(page)).toBe(true);

  await page.locator('.title header .back').click();
  await expect(button('On')).toHaveAttribute('aria-pressed', 'true');
  await watchMotion(page);
  await button('Off').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  await button('Auto').click();
  await expect.poll(() => motion(page)).toMatchObject({ hand: 1 });
  expect(await preference(page)).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => motion(page)).toEqual({ hand: 0, roll: 0, shake: 0 });
  expect(errors).toEqual([]);
});

test('reduced motion disables decorative loops while keeping stationary stamps readable',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?offline&quality=low&seed=7');await page.waitForSelector('.title');
  // Exercise the real stylesheet classes without buying a pack or joining an online match.
  await page.evaluate(()=>{
    const host=document.createElement('div');host.id='motion-fixture';
    host.innerHTML='<div class="card r5"><i class="shine"></i></div><button class="pack r5">Pack</button><span class="emote me">⚽</span>';
    host.style.position='fixed';host.style.pointerEvents='none';document.body.append(host);
  });
  const style=(selector:string)=>page.locator('#motion-fixture '+selector).evaluate(el=>{
    const s=getComputedStyle(el);return {name:s.animationName,opacity:s.opacity,transform:s.transform,iterations:s.animationIterationCount};
  });
  expect((await style('.shine')).name).toBe('none');
  expect((await style('.pack')).name).toBe('none');
  expect(await style('.emote')).toMatchObject({name:'calm-stamp',opacity:'1',transform:'none',iterations:'1'});
  // Acknowledge the stamp for the same 2.2 seconds without any rotational/scale animation.
  await expect.poll(async()=>Number((await style('.emote')).opacity),{timeout:5000}).toBe(0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect.poll(async()=>(await style('.shine')).name).toBe('shine');
  await expect.poll(async()=>(await style('.pack')).name).toContain('tremble');
});
