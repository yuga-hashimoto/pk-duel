import {expect,test} from '@playwright/test';
import {Vector3} from 'three';
import {BALL_R,SPOT_Z} from '../src/core/constants';
import {Fk} from '../src/core/pose';
import {cardOf,takerSkill} from '../src/core/cards';
import type {KickSim,Input} from '../src/core/session';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {GameView} from '../src/render/gameView';
import type {Pose} from '../src/core/types';
interface Pk {controller:GameController;store:typeof useGame;club:typeof useClub;view:GameView}
interface Driver {sim:KickSim;react():void;onResult():void;afterResult(skipped:boolean):void}

test('Maya plays an actual grounded arcade PK with her forehead and the existing scored ball physics',async({page,isMobile},testInfo)=>{
  await page.setViewportSize(isMobile?{width:320,height:640}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const card=cardOf('maya_torpedo')!;if(card.kind!=='taker')throw Error('Expected taker');
  const before=await page.evaluate(()=>{
    const {controller:c,club,store}=window.__pk as unknown as Pk,p=club.getState().profile;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'beginner'});
    // Use a test-owned card, never a real account acquisition.
    club.getState().set({profile:{...p,owned:{...p.owned,maya_torpedo:3}}});
    store.getState().set({screen:'team'});
    return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};
  });
  await page.locator('.album-filters input[type=search]').fill(card.profile.name.en);
  const tile=page.locator('.album button:has(img[src*="/maya_torpedo.webp"])');
  await expect(tile).toContainText('Diving header');await tile.click();
  await expect(page.locator('.detail h2')).toHaveText('Maya Torpedo');
  await expect(page.locator('.detail .skill')).toContainText('Diving header');
  await page.locator('.card-trial').click();await expect(page.locator('.score .trial-card-label')).toContainText('Lv.3');
  const observed=await page.evaluate(isMobile=>{
    const {controller,store,view}=window.__pk as unknown as Pk,c=controller as unknown as Driver,s=c.sim;
    let contact:Pose|null=null,vel:unknown=null,photo:string|null=null;
    for(let i=0;i<1600&&!s.result;i++){
      const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
      if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'low',aim:{x:2.7,y:.6},power:.9,curl:0};
      const beforeBall=s.phase==='runup'&&s.t>-.013?structuredClone(s.o.world.ball):null;
      s.step(input);
      if(s.events.some(e=>e.type==='kick')){
        contact=structuredClone(s.shooterPose);vel={...s.o.world.ball.vel};
        // Capture the actual visual pose emitted by this PK simulation.
        view.pose(s.shooterPose,s.keeperPose,beforeBall??s.o.world.ball);
        view.frame({pos:{x:3.6,y:1.5,z:12.3},look:{x:0,y:.35,z:11.55},fov:isMobile?55:38},beforeBall??s.o.world.ball,0,{netTouch:false,hand:0,real:0});
        photo=view.renderer.domElement.toDataURL('image/png');
        c.react();
      }
    }
    if(!contact||!s.result)throw Error('No real penalty strike or verdict');
    const out={contact,vel,photo,result:s.result,release:s.releaseAnalysis,form:s.form,skill:s.o.skill?.shooter,signature:store.getState().hud.signature};
    c.onResult();c.afterResult(false);return out;
  },isMobile);
  if(observed.photo)await testInfo.attach('actual-pk-contact',{body:Buffer.from(observed.photo.split(',')[1]!,'base64'),contentType:'image/png'});
  expect(observed.form).toBe('divingHeader');expect(observed.skill).toEqual(takerSkill(card,3));
  expect(observed.release).not.toBeNull();expect(observed.result.technique).toBe('low');
  const fk=new Fk().update(observed.contact),forehead=fk.point('head',0,.175,.083,new Vector3()),ball=new Vector3(0,BALL_R,SPOT_Z);
  expect(Math.abs(forehead.distanceTo(ball)-BALL_R)).toBeLessThan(.035);
  expect(fk.pos.hips.z-fk.pos.head.z).toBeGreaterThan(.45);
  expect(fk.pos.footL.distanceTo(ball)).toBeGreaterThan(.6);expect(fk.pos.footR.distanceTo(ball)).toBeGreaterThan(.6);
  expect((observed.vel as {z:number}).z).toBeLessThan(-1);
  expect(['goal','saved','miss','post']).toContain(observed.result.outcome);
  await expect(page.locator('.banner .chips')).toContainText('Low drive');
  // Regular trial rules remain: no ownership, roster, reward or record writes.
  expect(await page.evaluate(()=>{const {club,store}=window.__pk as unknown as Pk;return {profile:club.getState().profile,records:store.getState().records,settings:store.getState().settings};})).toEqual(before);
});

test('the new specialist can be selected in a normal PK lineup and the real shot is recorded under that card',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:640}:{width:800,height:450});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,club,store}=window.__pk as unknown as Pk,p=club.getState().profile;
    c.saveSettings({language:'en',tutorialDone:true,difficulty:'beginner'});
    club.getState().set({profile:{...p,owned:{...p.owned,maya_torpedo:3}}});
    store.getState().set({screen:'team'});
  });
  await page.locator('.squad button').nth(1).click();
  await page.locator('.album-filters input[type=search]').fill('Maya Torpedo');
  await page.locator('.album button:has(img[src*="/maya_torpedo.webp"])').click();
  await page.getByRole('button',{name:'Add to the team',exact:true}).click();
  await expect(page.locator('.squad button').nth(1).locator('img')).toHaveAttribute('src',/maya_torpedo\.webp/);
  const result=await page.evaluate(()=>{
    const {controller,store}=window.__pk as unknown as Pk;
    controller.startMatch({mode:'shooter',difficulty:'beginner',opponent:'silva',soloLength:3});
      const c=controller as unknown as Driver&{advance():void},s=c.sim;
      for(let i=0;i<1600&&!s.result;i++){
        const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
        if(s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'low',aim:{x:-2.8,y:.5},power:.95,curl:0};
        s.step(input);
      }
      if(!s.result)throw Error('No actual PK verdict');
      const shot=s.result,form=s.form,id=s.o.shooter.id;
      c.onResult();c.advance();return {shot,form,id,record:store.getState().records.at(-1)};
  });
  expect(result.id).toBe('maya_torpedo');expect(result.form).toBe('divingHeader');
  expect(result.record).toMatchObject({playerCard:{id:'maya_torpedo',level:3},technique:'low',outcome:result.shot.outcome});
  expect(result.record?.releaseGrade).not.toBe('none');
});
