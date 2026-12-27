import {expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame,emptyHud} from './store';
import {DEFAULTS} from '../storage/db';

it('completes a chosen lesson back to the open lesson list, but blocks an unfinished interactive attempt',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const quit=vi.fn(()=>useGame.getState().set({screen:'title',paused:false})),startTutorial=vi.fn();
  Object.assign(c,{quit,startTutorial,flow:{kind:'tutorial',course:'full',step:8,single:true}});
  useGame.getState().set({screen:'play',tutorialPickerOpen:false,hud:{...emptyHud,tutorial:{course:'full',step:8,done:false,watch:false,single:true}}});
  c.tutorialNext();
  expect(quit).not.toHaveBeenCalled();expect(startTutorial).not.toHaveBeenCalled();
  useGame.getState().patchHud({tutorial:{course:'full',step:8,done:true,watch:false,single:true}});
  c.tutorialNext();
  expect(quit).toHaveBeenCalledOnce();expect(startTutorial).not.toHaveBeenCalled();
  expect(useGame.getState()).toMatchObject({screen:'solo',tutorialPickerOpen:true});
});

it('skipping a single lesson returns to the list without marking first-time onboarding done',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const saveSettings=vi.fn(),demo=vi.fn(),audio={setSlow:vi.fn(),calm:vi.fn()};
  Object.assign(c,{saveSettings,demo,audio,flow:{kind:'tutorial',course:'full',step:5,single:true}});
  useGame.getState().set({screen:'play',settings:{...DEFAULTS,tutorialDone:false},tutorialPickerOpen:false});
  c.tutorialExit();
  expect(saveSettings).not.toHaveBeenCalled();expect(demo).toHaveBeenCalledOnce();
  expect(useGame.getState()).toMatchObject({screen:'solo',tutorialPickerOpen:true,settings:{tutorialDone:false}});
});

it('starts valid selected steps only and leaves the normal full course behavior intact',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const nextKick=vi.fn();Object.assign(c,{nextKick,flow:null});
  c.startTutorial('full',999,true);expect(nextKick).not.toHaveBeenCalled();
  c.startTutorial('full',8,true);
  expect((c as unknown as {flow:unknown}).flow).toMatchObject({kind:'tutorial',course:'full',step:8,single:true});
  c.startTutorial('first');
  expect((c as unknown as {flow:unknown}).flow).toMatchObject({kind:'tutorial',course:'first',step:0});
  expect((c as unknown as {flow:{single?:boolean}}).flow.single).not.toBe(true);
  expect(nextKick).toHaveBeenCalledTimes(2);
});
