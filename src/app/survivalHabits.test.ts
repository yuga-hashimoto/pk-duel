import {beforeAll,describe,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {initPhysics,PkWorld} from '../core/world';
import {DIFFICULTIES,type DifficultyConfig} from '../core/difficulty';
import {KEEPERS,SHOOTERS,type KeeperProfile,type ShooterProfile} from '../core/roster';
import {habits} from '../core/stats';
import type {KickRecord,Role} from '../core/types';
import type {KickSim} from '../core/session';

let world:PkWorld;
beforeAll(async()=>{await initPhysics();world=new PkWorld()});
const kick=(x:number):KickRecord=>({at:0,mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'mizuno',success:true,outcome:'goal',
  target:{x,y:.6},crossing:{x,y:.6},speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:null,timingErrorMs:0,decisions:[]});
const normal=[kick(2.5),kick(2.5),kick(2.5)],run=[kick(-2.5)];
function build(human:Role|null,stage:'menu'|'intro',kicks:KickRecord[],extra:{fixedSeed?:number;scenario?:object;readHistory?:()=>KickRecord[];survival?:boolean}={}){
  const controller={world,stage,flow:{kind:'match',cfg:{survival:extra.survival??true},kicks},scenario:extra.scenario??null,
    storage:{all:extra.readHistory??(()=>normal)},view:{resetBall:vi.fn(),cheer:vi.fn()},buffer:{clear:vi.fn()},
    calm:vi.fn(),rand:()=>.42,dressed:vi.fn(),snap:vi.fn(),sim:null as KickSim|null};
  const build= (GameController.prototype as unknown as {build(human:Role|null,shooter:ShooterProfile,keeper:KeeperProfile,cfg:DifficultyConfig,difficulty:'pro',pressure:number,skill?:object,fixedSeed?:number):void}).build;
  build.call(controller,human,SHOOTERS[0]!,KEEPERS[0]!,DIFFICULTIES.pro,'pro',0,{},extra.fixedSeed);
  return controller.sim!.o.habits;
}
describe('survival history isolation',()=>{
  it('ignores regular records for the first survival kick even when starting from the menu',()=>{
    expect(build('shooter','menu',[])).toEqual(habits([]));
  });
  it('learns only the current streak on subsequent kicks and not during the demo',()=>{
    expect(build('shooter','intro',run)).toEqual(habits(run));
    expect(build(null,'menu',run)).toEqual(habits(normal));
  });
});

it('does not read match history for isolated guided practice or fixed seed daily kicks',()=>{
  const readHistory=vi.fn(()=>{throw new Error('isolated kick read history')});
  expect(build('keeper','intro',[],{scenario:{},readHistory})).toEqual(habits([]));
  expect(build('keeper','intro',[],{fixedSeed:99,readHistory})).toEqual(habits([]));
  expect(readHistory).not.toHaveBeenCalled();
});

it('isolates the keeper streak from ordinary history and learns only this run',()=>{
  const readHistory=vi.fn(()=>{throw Error('keeper survival read ordinary history')});
  const dive:KickRecord={...kick(2),mode:'keeper',role:'keeper',outcome:'saved',keeperTarget:{x:-2,y:1},keeperCommitAt:-.2};
  expect(build('keeper','menu',[],{readHistory})).toEqual(habits([]));
  expect(build('keeper','intro',[dive],{readHistory})).toEqual(habits([dive]));
  expect(readHistory).not.toHaveBeenCalled();
});
it('starts both streak roles as fixed Pro without changing ordinary preferences',()=>{
  const c=Object.create(GameController.prototype) as GameController,startMatch=vi.fn();
  Object.assign(c,{startMatch});
  c.startSurvival();c.startSurvival('keeper');
  expect(startMatch.mock.calls).toEqual([[{mode:'shooter',difficulty:'pro',opponent:null,survival:true}],[{mode:'keeper',difficulty:'pro',opponent:null,survival:true}]]);
});

it('ordinary CPU kicks use observations about the human’s current role only',()=>{
  const dive:KickRecord={...kick(2),mode:'keeper',role:'keeper',outcome:'saved',keeperTarget:{x:-2,y:1},keeperCommitAt:-.2};
  expect(build('shooter','intro',[],{survival:false,readHistory:()=>Array(10).fill(dive)})).toEqual(habits([]));
  expect(build('keeper','intro',[],{survival:false,readHistory:()=>normal})).toEqual(habits([]));
  expect(build('shooter','intro',[],{survival:false,readHistory:()=>normal})).toEqual(habits(normal));
});
