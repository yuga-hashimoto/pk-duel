import {beforeAll,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';
import {DIFFICULTIES} from '../core/difficulty';
import {goalieProfile,takerProfile,takerSkill,cardOf} from '../core/cards';
import {habits,learnt} from '../core/stats';
import type {KickOptions,KickSim} from '../core/session';
import {initPhysics,PkWorld} from '../core/world';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld()});

it('retains the original selected kick conditions without keeping the live physics world or seed in the repeatable scenario',()=>{
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn();
  const taker=cardOf('aoi')!;if(taker.kind!=='taker')throw Error('test card');
  const options:KickOptions={world:{} as PkWorld,seed:33,cfg:{...DIFFICULTIES.pro,feintRate:.77},habits:habits([]),pressure:.8,shooter:takerProfile('aoi'),keeper:goalieProfile('silva'),human:'shooter',skill:{shooter:takerSkill(taker,3)},playerFoot:'left'};
  Object.assign(c,{flow:{kind:'match',kicks:[{role:'shooter',difficulty:'pro'}],setups:[options]},startPractice});
  useGame.getState().set({screen:'result',result:{mode:'shooter',won:null,kicks:[],you:[true],cpu:[]}});
  c.practiceFromResult(0);
  const [s,first]=startPractice.mock.calls[0]!;
  expect(first).toBe(options);
  expect(s.replaySetup).toMatchObject({cfg:options.cfg,pressure:.8,shooter:options.shooter,keeper:options.keeper,habits:options.habits,skill:options.skill,playerFoot:'left',human:'shooter'});
  expect(s.replaySetup).not.toHaveProperty('world');expect(s.replaySetup).not.toHaveProperty('seed');
  expect(s.manualRecord).toBeUndefined();
  expect(s.trialCard).toBeUndefined();expect(s.returnToResult).toBe(true);
});

it('builds a fresh next kick from the captured conditions, rather than current lineup, AI habits or foot',()=>{
  const taker=cardOf('aoi')!;if(taker.kind!=='taker')throw Error('test card');
  const replaySetup={cfg:{...DIFFICULTIES.pro,feintRate:.77},habits:learnt([2,2,5]),pressure:.8,shooter:takerProfile('aoi'),keeper:goalieProfile('silva'),human:'shooter' as const,skill:{shooter:takerSkill(taker,3)},playerFoot:'left' as const};
  const storage=vi.fn(()=>{throw Error('historical practice must not learn your current history')});
  const c={world,scenario:{replaySetup},flow:{kind:'practice'},retryPractice:false,practiceOptions:null,sim:null as KickSim|null,
    storage:{all:storage},view:{resetBall:vi.fn(),cheer:vi.fn()},buffer:{clear:vi.fn()},calm:vi.fn(),rand:()=>.42,dressed:vi.fn(),snap:vi.fn()};
  const build=(GameController.prototype as unknown as {build(human:'shooter',shooter:typeof replaySetup.shooter,keeper:typeof replaySetup.keeper,cfg:typeof replaySetup.cfg,difficulty:'pro',pressure:number):void}).build;
  build.call(c,'shooter',takerProfile('sato'),goalieProfile('mizuno'),DIFFICULTIES.pro,'pro',0);
  expect(c.sim?.o).toMatchObject({...replaySetup,seed:Math.floor(.42*4294967296)});
  expect(c.sim?.o.world).toBe(world);expect(storage).not.toHaveBeenCalled();
});

it('returns from result-launched practice to the exact previous result and setup list without replaying the match',()=>{
  const c=Object.create(GameController.prototype) as GameController;
  const flow={kind:'match',cfg:{mode:'shooter'},kicks:[],setups:[]},result={mode:'shooter' as const,won:null,kicks:[],you:[true,false],cpu:[]};
  const quit=vi.fn(()=>{Object.assign(c,{flow:null,reviewedMatch:null});useGame.getState().set({screen:'title',paused:false});});
  Object.assign(c,{flow:{kind:'practice',s:{returnToResult:true}},reviewedMatch:{flow,result},quit});
  const settings=useGame.getState().settings,records=useGame.getState().records;
  useGame.getState().set({screen:'play',result:null,paused:true});
  expect(c.canReturnToResult).toBe(true);c.returnToResult();
  expect(quit).toHaveBeenCalledTimes(1);
  expect((c as unknown as {flow:unknown}).flow).toBe(flow);
  expect(useGame.getState()).toMatchObject({screen:'result',result,settings,records,paused:false});
  expect(c.canReturnToResult).toBe(false);
  c.returnToResult();expect(quit).toHaveBeenCalledTimes(1);
});
