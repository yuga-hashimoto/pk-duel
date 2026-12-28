import {expect,test,type Browser,type Page} from '@playwright/test';
import type {KickSim} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk {controller:{sim:KickSim;onResult():void;advance():void;startSuddenDeath():void;quit():void;saveSettings(p:object):void};store:typeof useGame}
const NOW=new Date('2026-12-29T03:00:00Z'),TODAY=Math.floor((NOW.getTime()+9*3_600_000)/86_400_000);

/** Finishes the five kicks with `wins` successes; only the verdicts are chosen. */
const play=(page:Page,wins:number)=>page.evaluate(wins=>{
  const {controller:c,store}=window.__pk as unknown as Pk;
  for(let n=0;n<8&&store.getState().screen==='play';n++){
    const s=c.sim;
    for(let i=0;i<1600&&!s.result;i++)s.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
    s.result!.outcome=s.o.human==='keeper'?(n<wins?'saved':'goal'):(n<wins?'goal':'saved');
    c.onResult();c.advance();
  }
  const g=store.getState();return {screen:g.screen,day:g.result?.daily?.day,records:g.records.length,best:g.settings.daily.best};
},wins);
const fits=(page:Page,selector:string)=>page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1);

test('a challenge link leads a new player through the same five kicks and on to the next link',async({page,isMobile,request})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  const counted:string[]=[];
  page.on('request',r=>{if(r.url().endsWith('/api/count'))counted.push((r.postDataJSON() as {event:string}).event);});
  await page.clock.setFixedTime(NOW);
  await page.goto(`/?d=${TODAY}-3&l=ja&quality=low&seed=7`);
  const card=page.locator('.invite-card');
  await expect(card).toContainText(/挑戦状が届いた|You have been challenged/);
  await expect(card).toContainText('3/5');
  expect(new URL(page.url()).search).toBe('?quality=low&seed=7');
  await expect(page.locator('.title [data-primary]')).toHaveCount(1);
  expect(await fits(page,'.invite-card')).toBe(true);
  // The keyboard and the gamepad share menu navigation: the card is where it starts.
  await page.keyboard.press('ArrowDown');await expect(card.locator('.big')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.score .dots i')).toHaveCount(5);
  expect(await play(page,4)).toEqual({screen:'result',day:TODAY,records:0,best:4});
  const verdict=page.locator('.res-dare');
  await expect(verdict).toHaveAttribute('data-dare','dareWin');await expect(verdict).toContainText('3/5');
  await page.getByRole('button',{name:/結果を共有|Share score/}).first().click();
  const text=await page.locator('.res-preview textarea').inputValue(),lines=text.split('\n');
  expect(lines.at(-1)).toMatch(new RegExp(`^http://localhost:\\d+/\\?d=${TODAY}-4&l=(ja|en)$`));
  expect(lines.at(-2)).toMatch(/超えられる\?|Can you beat it\?/);
  await page.locator('.res-preview > button').click();
  // Playing again keeps the same score to beat; any other match forgets it.
  await page.locator('.res-foot .big').click();await play(page,2);
  await expect(verdict).toHaveAttribute('data-dare','dareLose');await expect(verdict).toContainText('3/5');
  await page.evaluate(()=>{const c=(window.__pk as unknown as Pk).controller;c.quit();c.startSuddenDeath();});
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().result)).toBeNull();
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.quit());
  await expect(card).toHaveCount(0);
  await expect.poll(()=>counted).toEqual(expect.arrayContaining(['new','open','dare_open','dare_play','dare_done','match','share']));
  expect(counted.filter(e=>e==='dare_done')).toHaveLength(1);
  // The server words the preview and makes its addresses absolute.
  const html=await (await request.get(`/?d=${TODAY}-3&l=ja&evil=%22%3E`)).text();
  expect(html).toContain('<title>挑戦状:相手は3/5 | ピケスタ</title>');
  expect(html).toMatch(/property="og:image" content="http:\/\/[^"/]+\/og\.jpg"/);
  expect(html).toContain(`?d=${TODAY}-3&l=ja"`);
  expect(html).not.toContain('evil');
  const plain=await (await request.get('/?l=ja')).text();
  expect(plain).toContain('<title>ピケスタ | 3D PKゲーム</title>');expect(plain).toContain('/?l=ja"');
  expect(await (await request.get('/')).text()).toContain('<title>PK Stars</title>');
  expect((await request.head(`/?d=${TODAY}-3`)).status()).toBe(200);
  const etag=(await request.get('/')).headers().etag;
  if(etag)expect([200,304]).toContain((await request.get('/',{headers:{'if-none-match':etag}})).status());
});

test('an old challenge offers today’s five without comparing, and a broken link is an ordinary start',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.clock.setFixedTime(NOW);
  await page.goto(`/?offline&quality=low&d=${TODAY-7}-5&l=en`);
  const card=page.locator('.invite-card');
  await expect(card).toContainText(/期限切れ|has ended/);await expect(card).not.toContainText('5/5');
  await card.locator('.big').click();
  expect((await play(page,3)).day).toBe(TODAY);
  await expect(page.locator('.res-dare')).toHaveCount(0);
  await page.goto(`/?offline&quality=low&d=${TODAY-6}-2`);
  await card.locator('.big').click();
  expect((await play(page,2)).day).toBe(TODAY-6);
  await expect(page.locator('.res-dare')).toHaveAttribute('data-dare','dareDraw');
  await page.goto(`/?offline&quality=low&d=${TODAY}-6&join=12`);
  await expect(page.locator('.title')).toBeVisible();await expect(card).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?offline&quality=low');
  await page.goto('/?offline&l=ja&quality=low');
  await expect(page.locator('.title')).toBeVisible();await expect(card).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?offline&quality=low');
  await page.goto('/?offline&quality=low&join=1234');
  await expect(card).toContainText(/友だちが待っています|Your friend is waiting/);
  await card.locator('.invite-close').click();await expect(card).toHaveCount(0);
  await expect(page.locator('.title [data-primary]')).toHaveCount(1);
});

test('a friend who opens the sent link is in the match with one tap',async({browser}:{browser:Browser},info)=>{
  test.setTimeout(180_000);
  const use=info.project.use,make=async()=>{
    const c=await browser.newContext({...(use.viewport?{viewport:use.viewport}:{}),baseURL:use.baseURL!});
    await c.addInitScript(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:async(d:ShareData)=>{(window as unknown as {__sent:string}).__sent=d.text!;}});});
    return {c,p:await c.newPage()};
  };
  const host=await make(),guest=await make();
  await host.p.goto('/?quality=low');await expect(host.p.locator('.me .tier')).toBeVisible();
  await host.p.evaluate(()=>(window.__pk as unknown as {controller:{seek(w:object):Promise<void>}}).controller.seek({mode:'friend'}));
  await expect(host.p.locator('.seek .code')).toHaveValue(/^\d{4}$/);const code=await host.p.locator('.seek .code').inputValue();
  await host.p.locator('.send-invite-link').click();
  const link=await host.p.evaluate(()=>(window as unknown as {__sent:string}).__sent);
  expect(link).toMatch(new RegExp(`\\?join=${code}&l=(ja|en)$`));
  await guest.p.goto(`${link}&quality=low`);
  await guest.p.locator('.invite-card .big').click();
  await expect(guest.p.locator('.versus .card')).toHaveCount(12,{timeout:30_000});
  await expect(host.p.locator('.versus .card')).toHaveCount(12,{timeout:30_000});
  await host.c.close();await guest.c.close();
});
