import {describe,it,expect} from 'vitest';
import {gradeRelease,releaseReport} from './releaseReport';
import {shooterReleaseForm} from './shooterReleaseForm';
import type {KickRecord} from './types';

const shot=(p:Partial<KickRecord>={}):KickRecord=>({
  at:0,mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'brandt',success:false,outcome:'saved',
  target:{x:2,y:1},crossing:{x:2,y:1},speed:20,keeperTarget:{x:2,y:1},keeperCommitAt:-.1,shooterLockedAt:-.1,reactionMs:10,timingErrorMs:0,decisions:[],releaseGrade:'within',...p,
});
describe('actual release timing form',()=>{
  it('uses the raw effective accuracy penalty and does not call an early tactical choice late',()=>{
    expect(gradeRelease(releaseReport(-.4,.05))).toBe('early');
    expect(gradeRelease(releaseReport(0,.05))).toBe('within');
    expect(gradeRelease(releaseReport(.05001,.05))).toBe('late');
    expect(gradeRelease(releaseReport(.05,.05))).toBe('within');
    expect(gradeRelease(null)).toBe('none');
  });
  it('separates each release decision from actual goal outcomes',()=>{
    expect(shooterReleaseForm([
      shot({releaseGrade:'early',outcome:'goal',success:true}),
      shot(),shot({releaseGrade:'late',outcome:'goal',success:true}),shot({releaseGrade:'none',timingErrorMs:null,outcome:'miss'}),
    ],'pro')).toEqual({attempts:4,early:{attempts:1,goals:1},within:{attempts:1,goals:0},late:{attempts:1,goals:1},none:{attempts:1,goals:0}});
  });
  it('ignores legacy unclassified, invalid, nonregular, keeper, and other difficulty records',()=>{
    const old=shot();delete old.releaseGrade;
    const invalid=shot();Object.assign(invalid,{releaseGrade:'unknown'});
    expect(shooterReleaseForm([old,invalid,shot({mode:'duel'}),shot({mode:'practice'}),shot({mode:'tutorial'}),shot({role:'keeper',mode:'shootout'}),shot({difficulty:'amateur'}),shot({mode:'shootout'})],'pro'))
      .toEqual({attempts:1,early:{attempts:0,goals:0},within:{attempts:1,goals:0},late:{attempts:0,goals:0},none:{attempts:0,goals:0}});
  });
  it('uses at most the most recent twenty classified regular attempts',()=>{
    const old=Array.from({length:20},()=>shot({releaseGrade:'early',outcome:'goal'}));
    const recent=Array.from({length:20},()=>shot({releaseGrade:'late'}));
    expect(shooterReleaseForm([...old,...recent],'pro')).toEqual({attempts:20,early:{attempts:0,goals:0},within:{attempts:0,goals:0},late:{attempts:20,goals:0},none:{attempts:0,goals:0}});
  });
});
