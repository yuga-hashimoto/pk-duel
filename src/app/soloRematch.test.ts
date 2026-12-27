import {expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';
import {NEWCOMER,useClub} from './club';

it('only offers an exact CPU rematch on completed solo results, retaining the original settings',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const beginMatch=vi.fn();
  const cfg={mode:'shooter',difficulty:'pro',soloLength:3,opponent:null};
  const kicks=['brandt','silva','brandt'].map((opponentId,i)=>({role:'shooter',mode:'shooter',difficulty:'pro',opponentId,success:i<2}));
  Object.assign(c,{flow:{kind:'match',cfg,kicks},beginMatch});
  useClub.getState().set({profile:NEWCOMER});
  useGame.getState().set({screen:'result',graphicsLost:false});
  expect(c.canRematchSolo).toBe(true);
  c.rematchSolo();
  expect(beginMatch).toHaveBeenCalledWith(cfg,{opponents:['brandt','silva','brandt'],previous:2});
  useGame.getState().set({screen:'play'});
  expect(c.canRematchSolo).toBe(false);c.rematchSolo();expect(beginMatch).toHaveBeenCalledTimes(1);
  useGame.getState().set({screen:'result',graphicsLost:true});
  expect(c.canRematchSolo).toBe(false);c.rematchSolo();expect(beginMatch).toHaveBeenCalledTimes(1);
  useGame.getState().set({graphicsLost:false});
});
