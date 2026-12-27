import { expect, test } from '@playwright/test';

test('a goalkeeper can choose a specific approach to practise on a narrow phone or desktop', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/?seed=7&quality=low');
  await page.waitForSelector('.title');
  await page.locator('.solo-line').click();
  await page.locator('.modes button').filter({ hasText: /反復練習|Drill/ }).click();
  const runUp = page.getByRole('group', { name: /^(助走|Run-up)$/ });
  await expect(runUp.getByRole('button', { name: /おまかせ|Any/ })).toHaveAttribute('aria-pressed', 'true');
  await runUp.getByRole('button', { name: /跳ねる|Hop/ }).click();
  await expect(runUp.getByRole('button', { name: /跳ねる|Hop/ })).toHaveAttribute('aria-pressed', 'true');
  const kick = page.getByRole('group', { name: /^(蹴り方|Kicks)$/ });
  await kick.getByRole('button', { name: /強打|Power/ }).click();
  expect(await runUp.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.locator('.panel footer .big').click();
  await expect.poll(() => page.evaluate(() => {
    const sim = window.__pk.controller.sim as unknown as { runUp: string; technique: string; shooter: { plan: { hop: boolean } } };
    return [sim.runUp, sim.technique, sim.shooter.plan.hop];
  })).toEqual(['hop', 'instep', true]);
});
