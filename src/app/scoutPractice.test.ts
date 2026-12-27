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
