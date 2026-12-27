import {expect,test} from '@playwright/test';

test.use({serviceWorkers:'block'});
test('the first paint is visible during the engine download and a failed load can be retried',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  let unblock!:()=>void;
  const gate=new Promise<void>(resolve=>{unblock=resolve;});
  let allowMain=false,aborted=0;
  await page.route('**/assets/main-*.js',async route=>{
    // Chromium may request a module again after an aborted speculative load.
    // Keep the entire first navigation offline until the explicit retry.
    if(!allowMain){await gate;aborted++;await route.abort('failed');}
    else await route.continue();
  });
  try{
    await page.goto('/?offline&quality=low',{waitUntil:'commit'});
    const shell=page.locator('[data-boot-shell]');
    await expect(shell).toBeVisible();
    await expect(shell.getByRole('heading',{name:'PK Stars'})).toBeVisible();
    await expect(shell).toHaveAttribute('aria-busy','true');
    expect(await shell.evaluate(el=>el.getBoundingClientRect().width<=innerWidth+1)).toBe(true);
    unblock();
    await expect(shell).toHaveAttribute('aria-busy','false');
    await expect(shell.locator('[data-boot-message]')).toContainText(/Could not load|読み込めません/);
    expect(aborted).toBeGreaterThan(0);
    allowMain=true;
    await shell.locator('[data-boot-retry]').click();
    await expect(page.locator('.title')).toBeVisible();
    await expect(shell).toHaveCount(0);
  }finally{unblock();}
});
