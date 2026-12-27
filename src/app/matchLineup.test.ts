import {expect,it,vi} from 'vitest';
import {GameController,type MatchConfig} from './controller';
import {NEWCOMER,useClub} from './club';
import {useGame,type ReviewedKick} from './store';
import {cardOf,goalieSkill,takerSkill,STARTERS,type Owned,type Squad} from '../core/cards';

interface Flow {kicks:ReviewedKick[];playerCard?:{id:string;level:number}}
interface Internals {flow:Flow;matchKick(f:Flow):unknown}
const start=(mode:'shooter'|'keeper')=>{
  const c=Object.create(GameController.prototype) as GameController,build=vi.fn();
  Object.assign(c,{audio:{play:vi.fn()},rand:()=>.42,weather:vi.fn(),nextKick:vi.fn(),build,sim:{o:{playerFoot:'right'}}});
  const owned:Owned={...NEWCOMER.owned,[STARTERS.takers[1]!]:3,mizuno:2,aoi:5,silva:6};
  useClub.getState().set({profile:{...NEWCOMER,owned}});
  const cfg:MatchConfig={mode,difficulty:'pro',opponent:null,soloLength:3};
  c.startMatch(cfg);
  return {c:c as unknown as Internals,build,owned,cfg};
};
const changeProfile=(owned:Owned)=>{
  const squad:Squad={keeper:'silva',takers:['aoi',...STARTERS.takers.slice(2),STARTERS.takers[0]!]};
  useClub.getState().set({profile:{...NEWCOMER,squad,owned:{...owned,[STARTERS.takers[1]!]:8,mizuno:9}}});
};

it('retains the match-start taker order and trained levels if the account syncs between kicks',()=>{
  const {c,build,owned}=start('shooter');
  try{
    c.matchKick(c.flow);expect(c.flow.playerCard).toEqual({id:STARTERS.takers[0],level:1});
    c.flow.kicks.push({success:true} as ReviewedKick);
    changeProfile(owned);c.matchKick(c.flow);
    const card=cardOf(STARTERS.takers[1]!)!;if(card.kind!=='taker')throw Error('test card');
    expect(c.flow.playerCard).toEqual({id:card.id,level:3});
    expect(build.mock.calls.at(-1)?.[1].id).toBe(card.id);
    expect(build.mock.calls.at(-1)?.[6]).toEqual({shooter:takerSkill(card,3)});
  }finally{useClub.getState().set({profile:NEWCOMER});useGame.getState().set({screen:'title'});}
});

it('keeps the original keeper and level during a series, while a new match uses updated cards',()=>{
  const {c,build,owned,cfg}=start('keeper');
  try{
    c.matchKick(c.flow);expect(c.flow.playerCard).toEqual({id:'mizuno',level:2});
    c.flow.kicks.push({success:true} as ReviewedKick);
    changeProfile(owned);c.matchKick(c.flow);
    const card=cardOf('mizuno')!;if(card.kind!=='keeper')throw Error('test card');
    expect(c.flow.playerCard).toEqual({id:card.id,level:2});
    expect(build.mock.calls.at(-1)?.[2].id).toBe(card.id);
    expect(build.mock.calls.at(-1)?.[6]).toEqual({keeper:goalieSkill(card,2)});
    (c as unknown as GameController).startMatch(cfg);c.matchKick(c.flow);
    expect(c.flow.playerCard).toEqual({id:'silva',level:6});
  }finally{useClub.getState().set({profile:NEWCOMER});useGame.getState().set({screen:'title'});}
});
