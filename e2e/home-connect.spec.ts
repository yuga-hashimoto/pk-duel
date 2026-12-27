import { expect, test } from '@playwright/test';

test('a pending sign-in never traps the player on the home screen', async ({ page }) => {
  // Keep the local test server's join request pending until the player has entered a CPU match.
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/join', async (route) => {
    await pending;
    await route.continue().catch(() => undefined);
  });
  try {
    await page.goto('/?seed=7&quality=low');
    await page.waitForSelector('.title');
    await page.evaluate(() => window.__pk.controller.saveSettings({ tutorialDone: true }));
    await expect(page.locator('.title .me')).toContainText(/接続中|Connecting/);
    const cpu = page.locator('.title nav > .big');
    await expect(cpu).toContainText(/CPUと対戦|Play the CPU/);
    await expect(cpu).toBeEnabled();
    await cpu.click();
    await expect(page.locator('.hud')).toBeVisible();
    await page.waitForFunction(() => window.__pk.controller.hub.enabled);
    await expect(page.locator('.score .cpu')).toBeVisible();
  } finally { release(); }
});
