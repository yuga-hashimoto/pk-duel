import {expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';

it('only a scout-launched practice can return to the preserved match setup',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const quit=vi.fn(()=>useGame.getState().set({screen:'title',paused:false}));
  Object.assign(c,{quit,flow:{kind:'practice',s:{returnToSetup:true}}});
  const before=useGame.getState().settings;
  useGame.getState().set({screen:'play',setupMode:'keeper',opponent:'vega',paused:true});
  expect(c.canReturnToMatchSetup).toBe(true);
  c.returnToMatchSetup();
  expect(quit).toHaveBeenCalledTimes(1);
  expect(useGame.getState()).toMatchObject({screen:'setup',setupMode:'keeper',opponent:'vega',paused:false,settings:before});
  for(const flow of [{kind:'practice',s:{}},{kind:'duel'},{kind:'match'},null]){
    Object.assign(c,{flow});useGame.getState().set({screen:'play'});
    expect(c.canReturnToMatchSetup).toBe(false);
    c.returnToMatchSetup();
    expect(quit).toHaveBeenCalledTimes(1);expect(useGame.getState().screen).toBe('play');
  }
});

it('returns only report-launched drills to the corresponding stats role without changing records or settings',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const quit=vi.fn(()=>useGame.getState().set({screen:'title',paused:false}));
  const settings=useGame.getState().settings,records=useGame.getState().records;
  Object.assign(c,{quit,flow:{kind:'practice',s:{returnToStats:true,view:'keeper'}}});
  useGame.getState().set({screen:'play',statsRole:'shooter',paused:true});
  expect(c.canReturnToStats).toBe(true);
  c.returnToStats();
  expect(useGame.getState()).toMatchObject({screen:'stats',statsRole:'keeper',settings,records,paused:false});
  for(const f of [{kind:'practice',s:{returnToSetup:true}},{kind:'practice',s:{}},{kind:'match'},null]){
    Object.assign(c,{flow:f});useGame.getState().set({screen:'play'});
    expect(c.canReturnToStats).toBe(false);c.returnToStats();expect(quit).toHaveBeenCalledTimes(1);
  }
});
