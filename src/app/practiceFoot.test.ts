import {beforeAll,afterAll,afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';
import {NEWCOMER,useClub} from './club';
import {DEFAULTS} from '../storage/db';
import {STARTERS,takerProfile} from '../core/cards';
import {initPhysics,PkWorld} from '../core/world';
import {keyForPractice,describePracticeRecord,repeatPracticeRecord} from './practiceRecord';
import type {Scenario} from './scenarios';
import type {KickSim} from '../core/session';
const leftSquad={...STARTERS,takers:['rabi',...STARTERS.takers.slice(1)]};
const drill:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'silva',difficulty:'pro',patch:{feintRate:0},scale:.75,marks:'keeper',gaze:false,manualRecord:true,choose:true};
let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld();});
afterAll(()=>world.dispose());
afterEach(()=>{useGame.getState().set({settings:DEFAULTS});useClub.getState().set({profile:NEWCOMER});});
const fixture=()=>{
  const c=Object.create(GameController.prototype) as GameController;
  Object.assign(c,{world,view:{resetBall:vi.fn(),cheer:vi.fn()},buffer:{clear:vi.fn()},rand:()=>.33,calm:vi.fn(),dressed:vi.fn(),snap:vi.fn(),flow:{kind:'practice'},retryPractice:false});
  return c as unknown as {stagedKick:(s:Scenario,at:null)=>{hud:{foot:'left'|'right'}};sim:KickSim};
};
const select=(squad:typeof STARTERS,foot:'left'|'right')=>{
  useClub.getState().set({profile:{...NEWCOMER,squad,owned:{...NEWCOMER.owned,rabi:1}}});
  useGame.getState().set({settings:{...DEFAULTS,foot}});
};
it('uses the active taker card foot for fresh drills, not the hidden legacy setting',()=>{
  const c=fixture();select(leftSquad,'right');expect(takerProfile('rabi').foot).toBe('left');
  expect(c.stagedKick(drill,null).hud.foot).toBe('left');expect(c.sim.o.playerFoot).toBe('left');expect(c.sim.o.shooter.id).toBe('rabi');
  expect(useGame.getState().settings.foot).toBe('right');
  select(STARTERS,'left');expect(c.stagedKick(drill,null).hud.foot).toBe('right');expect(c.sim.o.playerFoot).toBe('right');
  expect(useGame.getState().settings.foot).toBe('left');
});
it('keeps previous nonmatching-foot records playable under their own original conditions, without mixing the new card-based best',()=>{
  const c=fixture();select(leftSquad,'right');
  const oldKey=keyForPractice(drill,'rabi','silva','right','auto')!,newKey=keyForPractice(drill,'rabi','silva','left','auto')!;
  expect(oldKey).not.toBe(newKey);
  const context={squad:leftSquad,foot:'right' as const,aid:'auto' as const};
  const old=repeatPracticeRecord(describePracticeRecord({key:oldKey,best:7})!,context)!;
  const fresh=repeatPracticeRecord(describePracticeRecord({key:newKey,best:2})!,context)!;
  expect(old).not.toBeNull();expect(fresh).not.toBeNull();
  expect(c.stagedKick(old,null).hud.foot).toBe('right');expect(keyForPractice(old,c.sim.o.shooter.id,c.sim.o.keeper.id,c.sim.o.playerFoot,'auto')).toBe(oldKey);
  expect(c.stagedKick(fresh,null).hud.foot).toBe('left');expect(keyForPractice(fresh,c.sim.o.shooter.id,c.sim.o.keeper.id,c.sim.o.playerFoot,'auto')).toBe(newKey);
  expect(useGame.getState().settings.foot).toBe('right');
});
it('replays a captured historical shooter condition unchanged and retains keeper history compatibility',()=>{
  const c=fixture();select(leftSquad,'right');c.stagedKick(drill,null);
  const captured={...c.sim.o,playerFoot:'right' as const};
  expect(c.stagedKick({...drill,replaySetup:captured},null).hud.foot).toBe('right');
  const keep:Scenario={...drill,human:'keeper',view:'keeper',shooter:'aoi',keeper:'mizuno',marks:'shooter'};
  expect(c.stagedKick(keep,null).hud.foot).toBe('right');
});
