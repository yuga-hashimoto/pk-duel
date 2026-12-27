import {describe,it,expect} from 'vitest';
import {keeperReadForm} from './readDrill';
import type {KickRecord} from './types';

const shot=(p:Partial<KickRecord>={}):KickRecord=>({
  at:0,mode:'keeper',role:'keeper',difficulty:'pro',opponentId:'aoi',success:false,
  outcome:'goal',target:{x:2,y:1},crossing:{x:-2,y:1},speed:20,
  keeperTarget:{x:2,y:1},keeperCommitAt:-.1,shooterLockedAt:-.2,reactionMs:10,
  timingErrorMs:null,decisions:[],keeperBeforeContact:true,...p,
});
describe('keeper read form in normal CPU matches',()=>{
  it('separates pre-contact directional skill from saves and physical crossing',()=>{
    expect(keeperReadForm([
      shot(),shot({outcome:'miss'}),shot({keeperTarget:{x:-2,y:1},outcome:'saved',success:true}),
      shot({keeperBeforeContact:false,keeperCommitAt:.02,outcome:'saved',success:true}),
      shot({keeperBeforeContact:null,keeperCommitAt:null,keeperTarget:null}),
    ],'pro')).toEqual({attempts:5,correct:2,wrong:1,late:1,noCommit:1});
  });
  it('excludes old records, malformed commitments, different roles, modes and difficulties',()=>{
    const old=shot();delete old.keeperBeforeContact;
    expect(keeperReadForm([
      old,shot({mode:'duel'}),shot({mode:'practice'}),shot({mode:'tutorial'}),shot({role:'shooter',mode:'shootout'}),
      shot({difficulty:'amateur'}),shot({keeperTarget:null}),shot({keeperBeforeContact:null}),
      shot({keeperCommitAt:NaN}),shot({target:{x:NaN,y:1}}),shot({mode:'shootout'}),
    ],'pro')).toEqual({attempts:1,correct:1,wrong:0,late:0,noCommit:0});
  });
  it('compares at most twenty most recent tracked shots rather than stale form',()=>{
    expect(keeperReadForm([...Array.from({length:20},()=>shot()),...Array.from({length:20},()=>shot({keeperTarget:{x:-2,y:1}}))],'pro'))
      .toEqual({attempts:20,correct:0,wrong:20,late:0,noCommit:0});
  });
});
