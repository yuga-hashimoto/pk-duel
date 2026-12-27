import { expect, test, type Page } from '@playwright/test';

interface PracticeState {
  settings: { difficulty: string; practice: { role: string; speed: number; marks: string; feints: string; technique: string; runUp: string; difficulty: string; opponents: Record<string, string> } };
  records: unknown[];
}
interface PracticeApp {
  controller: { scenario: unknown; saveSettings(s: object): void };
  store: { getState(): PracticeState };
}
const settings = (page: Page) => page.evaluate(() => (window.__pk as unknown as PracticeApp).store.getState().settings);
async function openDrills(page: Page) {
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({ hasText: /^Drills$/ }).click();
  await expect(page.locator('.panel h2')).toHaveText('Drills');
}

test('manual drills remember their last started setup across reload without changing the normal match difficulty', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.evaluate(() => window.__pk.controller.saveSettings({ language: 'en', difficulty: 'world', tutorialDone: true }));
  await expect(page.locator('.solo-line')).toContainText('Practice');
  await openDrills(page);
  const pick = (group: string, option: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name: option, exact: true });
  await pick('Role', 'Goalkeeper').click();
  await pick('Speed', '50%').click();
  await pick('Show signs', 'Off').click();
  await pick('Feints', 'On').click();
  await pick('Kicks', 'Curl').click();
  await pick('Run-up', 'Hop').click();
  await page.locator('.levels button').filter({ hasText: /^Beginner$/ }).click();
  const rival = page.locator('.players button').nth(1);
  await rival.click();
  const rivalText = await rival.innerText();
  // Editing a drill does not modify the persisted match difficulty.
  expect((await settings(page)).difficulty).toBe('world');
  await page.locator('.panel footer .big').click();
  await expect(page.locator('.pause')).toBeVisible();
  expect((await settings(page)).practice).toMatchObject({ role: 'keeper', speed: .5, marks: 'off', feints: 'on', technique: 'curl', runUp: 'hop', difficulty: 'beginner' });
  expect(await page.evaluate(() => (window.__pk as unknown as PracticeApp).controller.scenario)).toMatchObject({ human: 'keeper', difficulty: 'beginner', scale: .5, marks: null, technique: 'curl', cpuRunUp: 'hop' });

  await page.locator('.pause').click();
  await page.locator('.veil').getByRole('button', { name: 'Quit to title' }).click();
  await expect(page.locator('.title')).toBeVisible();
  await page.reload();
  await page.waitForSelector('.title');
  await openDrills(page);
  for (const [group, option] of [['Role', 'Goalkeeper'], ['Speed', '50%'], ['Show signs', 'Off'], ['Feints', 'On'], ['Kicks', 'Curl'], ['Run-up', 'Hop']]) {
    await expect(pick(group!, option!)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('.levels button[aria-pressed=true]')).toHaveText('Beginner');
  await expect(page.locator('.players button[aria-pressed=true]')).toHaveText(rivalText, { useInnerText: true });
  // Backing out of an unstarted edit retains the previous drill.
  await pick('Speed', '100%').click();
  await page.locator('.panel header .back').click();
  await page.locator('.modes button').filter({ hasText: /^Drills$/ }).click();
  await expect(pick('Speed', '50%')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.panel header .back').click();
  await page.locator('.modes button').filter({ hasText: /^Shooter$/ }).click();
  await expect(page.locator('.levels button[aria-pressed=true]')).toHaveText('World class');
  expect((await settings(page)).difficulty).toBe('world');
  expect(await page.evaluate(() => window.__pk.store.getState().records.length)).toBe(0);
  expect(errors).toEqual([]);
});
