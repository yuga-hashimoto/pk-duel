import {expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame,type MatchResult} from './store';

it('releases the completed CPU match when leaving its result without restarting the background or erasing records',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const state={flow:{kind:'match'},stage:'menu',quit:vi.fn()};
  Object.assign(c,state);
  const records=useGame.getState().records,settings=useGame.getState().settings;
  const result:MatchResult={mode:'keeper',won:null,kicks:[],you:[true,false,true],cpu:[]};
  useGame.getState().set({screen:'result',statsRole:'shooter',result});
  c.leaveCpuResult('stats');
  expect((c as unknown as {flow:unknown}).flow).toBeNull();
  expect(state.quit).not.toHaveBeenCalled();
  expect(useGame.getState()).toMatchObject({screen:'stats',statsRole:'keeper',records,settings,result});
  Object.assign(c,{flow:{kind:'match'},stage:'menu'});
  useGame.getState().set({screen:'result'});
  c.leaveCpuResult('title');
  expect((c as unknown as {flow:unknown}).flow).toBeNull();
  expect(useGame.getState()).toMatchObject({screen:'title',records,result});
});

it('never clears an active match or a multiplayer result through the offline result action',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const match={kind:'match'},duel={kind:'duel'};
  Object.assign(c,{flow:match,stage:'live'});
  useGame.getState().set({screen:'play'});
  c.leaveCpuResult('title');
  expect((c as unknown as {flow:unknown}).flow).toBe(match);
  Object.assign(c,{flow:duel,stage:'menu'});
  useGame.getState().set({screen:'result'});
  c.leaveCpuResult('stats');
  expect((c as unknown as {flow:unknown}).flow).toBe(duel);
  expect(useGame.getState().screen).toBe('result');
});
