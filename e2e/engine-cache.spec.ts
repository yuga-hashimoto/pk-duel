import {expect,test} from '@playwright/test';

test('separately hashed physics and renderer engines load during startup and are precached for offline play',async({page})=>{
  const sw=await page.request.get('/sw.js');
  expect(sw.ok()).toBe(true);
  const manifest=await sw.text();
  const engines=[...new Set(manifest.match(/assets\/(?:physics|renderer)-engine-[\w-]+\.js/g)??[])];
  expect(engines).toHaveLength(2);
  expect(engines.some(p=>p.includes('physics-engine-'))).toBe(true);
  expect(engines.some(p=>p.includes('renderer-engine-'))).toBe(true);
  await page.goto('/?offline&quality=low');await page.waitForSelector('.title');
  const loaded=await page.evaluate(()=>performance.getEntriesByType('resource').map(x=>x.name));
  for(const engine of engines)expect(loaded.some(url=>url.includes(engine))).toBe(true);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(async(assets)=>{
    const urls=(await Promise.all((await caches.keys()).map(async key=>(await (await caches.open(key)).keys()).map(r=>r.url)))).flat();
    return assets.every(asset=>urls.some(url=>new URL(url).pathname.endsWith('/'+asset)));
  },engines)).toBe(true);
});
