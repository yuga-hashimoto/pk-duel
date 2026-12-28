import {expect,test} from '@playwright/test';
import {keyForPractice,keyForTour} from '../src/app/practiceRecord';
import type {useClub} from '../src/app/club';
import type {useGame} from '../src/app/store';
import type {GameController} from '../src/app/controller';
import type {Scenario} from '../src/app/scenarios';
type Pk={controller:GameController;store:typeof useGame;club:typeof useClub};
test('practice history displays distinct records and repeats only a compatible fresh drill',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const squad=await page.evaluate(()=>(window.__pk as unknown as Pk).club.getState().profile.squad);
  const s:Scenario={manualRecord:true,human:'shooter',view:'shooter',shooter:squad.takers[0]!,keeper:'silva',difficulty:'amateur',patch:{feintRate:0},scale:.75,marks:null,gaze:false,targetZone:4};
  // Historical shooter feet can now be restored; a mismatched slow-motion setting
  // still makes the same drill incomparable without changing global settings.
  const fresh=keyForPractice(s,s.shooter,s.keeper,'right','auto')!,incompatible=keyForTour({...s,targetTour:true},s.shooter,s.keeper,'right','on')!;
  const keep:Scenario={...s,human:'keeper',view:'keeper',shooter:'aoi',keeper:squad.keeper,targetZone:undefined,readDrill:true};
  const other=keyForPractice(keep,keep.shooter,keep.keeper,'right','auto')!;
  await page.evaluate(records=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true,foot:'right',aid:'auto',difficulty:'legend',practiceRecords:records});
    store.getState().set({screen:'stats'});
  },[{key:fresh,best:4},{key:incompatible,best:9},{key:other,best:3}]);
  const region=page.getByRole('region',{name:'Practice personal bests'});
  await expect(region.locator('li')).toHaveCount(2);
  await expect(region.locator('li').filter({hasText:'Tour best: 9 kicks'}).getByRole('button',{name:'Try this drill'})).toBeDisabled();
  await expect(region.locator('li').filter({hasText:'Fresh-kick best (same drill): 4'})).toContainText('75%');
  await page.getByRole('button',{name:'Goalkeeper',exact:true}).click();
  await expect(region.locator('li')).toHaveCount(1);await expect(region).toContainText('Fresh-kick best (same drill): 3');
  await page.getByRole('button',{name:'Shooter',exact:true}).click();
  const before=await page.evaluate(()=>{const {store}=window.__pk as unknown as Pk,g=store.getState();return {practice:g.settings.practice,difficulty:g.settings.difficulty,records:g.records.length,personal:g.settings.practiceRecords};});
  await region.locator('li').filter({hasText:'Fresh-kick best (same drill): 4'}).getByRole('button',{name:'Try this drill'}).click();
  await expect.poll(()=>page.evaluate(()=>{const {store}=window.__pk as unknown as Pk,g=store.getState();return {screen:g.screen,record:g.hud.practiceRecord,zone:g.hud.targetDrill?.zone,mode:g.hud.mode,difficulty:g.hud.difficulty,pace:g.hud.practicePace?.current};})).toEqual({screen:'play',record:4,zone:4,mode:'practice',difficulty:'amateur',pace:.75});
  const after=await page.evaluate(()=>{const {store}=window.__pk as unknown as Pk,g=store.getState();return {practice:g.settings.practice,difficulty:g.settings.difficulty,records:g.records.length,personal:g.settings.practiceRecords};});
  expect(after).toEqual(before);
});
