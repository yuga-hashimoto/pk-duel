import {expect,test,type Page} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {KickSim,Input} from '../src/core/session';
import {cardOf} from '../src/core/cards';
import {TECHNIQUE_ORDER} from '../src/core/kick';
import type {Technique} from '../src/core/types';

interface PK {controller:GameController;store:typeof useGame;club:typeof useClub}
interface SimController {sim:KickSim;onResult():void;afterResult(skipped:boolean):void}
const card=cardOf('sofia_vale')!;
if(card.kind!=='taker')throw Error('Expected a taker');
const signature=card.signature;
const alternate:Technique=signature==='curl'?'knuckle':'curl';
const ready=(page:Page)=>page.waitForFunction(()=>(window.__pk as unknown as PK).store.getState().hud.choosing);
const selection=(page:Page)=>page.evaluate(()=>{const {controller,store}=window.__pk as unknown as PK;return {kind:controller.hub.kind,shown:store.getState().hud.technique,global:store.getState().settings.technique};});
async function boot(page:Page,isMobile:boolean){
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  return page.evaluate(()=>{const {controller,store,club}=window.__pk as unknown as PK;controller.saveSettings({language:'en',tutorialDone:true,technique:'inside'});return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};});
}
async function pick(page:Page,technique:Technique){
  await page.keyboard.press(`Digit${TECHNIQUE_ORDER.indexOf(technique)+1}`);
  await expect.poll(()=>selection(page)).toEqual({kind:technique,shown:technique,global:'inside'});
  await expect(page.locator('.kicks button[aria-pressed=true]')).toHaveCount(1);
}
async function finish(page:Page){
  return page.evaluate(()=>{
    const {controller:c}=window.__pk as unknown as PK,r=c as unknown as SimController,s=r.sim;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:c.hub.kind,aim:{x:2.7,y:1},power:.8,curl:0};
      s.step(input);
    }
    if(!s.result)throw Error('Kick did not finish');
    r.onResult();r.afterResult(false);
    return s.technique;
  });
}
test('card preview starts on the actual signature and keeps a keyboard choice across retry and fresh kick without global changes',async({page,isMobile})=>{
  const before=await boot(page,isMobile);
  await page.evaluate(()=>{const {controller,store}=window.__pk as unknown as PK;store.getState().set({screen:'team'});controller.startCardTrial('sofia_vale');});
  await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:signature,shown:signature,global:'inside'});
  await page.locator('.picker .tools button').click();
  const guide=page.locator('.sheet section'),rows=guide.locator('li');
  await expect(rows).toHaveCount(7);await expect(rows.first()).toHaveAttribute('data-signature','');
  await expect.poll(()=>rows.first().evaluate(el=>{
    const r=el.getBoundingClientRect(),s=el.closest('section')!.getBoundingClientRect();
    return r.top>=s.top&&r.bottom<=s.bottom&&r.bottom<=innerHeight;
  })).toBe(true);
  expect(await guide.evaluate(el=>[...el.querySelectorAll('li')].every(row=>{
    const marker=row.querySelector('marker'),path=row.querySelector('path[marker-end]');
    return !!marker&&document.querySelector('#'+CSS.escape(marker.id))===marker&&path?.getAttribute('marker-end')===`url(#${marker.id})`;
  }))).toBe(true);
  await guide.getByRole('button',{name:'Close',exact:true}).click();
  await expect(guide).toHaveCount(0);
  await pick(page,alternate);
  expect(await finish(page)).toBe(alternate);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceRetry());await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:alternate,shown:alternate,global:'inside'});
  expect(await finish(page)).toBe(alternate);
  await page.evaluate(()=>(window.__pk as unknown as PK).controller.practiceNext());await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:alternate,shown:alternate,global:'inside'});
  expect(await page.evaluate(()=>{const {store,club}=window.__pk as unknown as PK;return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};})).toEqual(before);
});

test('a new drill and regular match use the global preference rather than a previous set choice',async({page,isMobile})=>{
  await boot(page,isMobile);
  const start=()=>page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller;c.startPractice({human:'shooter',view:'shooter',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{},scale:1,marks:null,gaze:false,choose:true});});
  await start();await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:'inside',shown:'inside',global:'inside'});
  await pick(page,'instep');
  await start();await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:'inside',shown:'inside',global:'inside'});
  await page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller;c.startCardTrial('sofia_vale');});await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:signature,shown:signature,global:'inside'});
  await pick(page,alternate);
  await page.evaluate(()=>{const c=(window.__pk as unknown as PK).controller;c.startMatch({mode:'shooter',difficulty:'beginner',opponent:'mizuno'});});await ready(page);
  await expect.poll(()=>selection(page)).toEqual({kind:'inside',shown:'inside',global:'inside'});
});
