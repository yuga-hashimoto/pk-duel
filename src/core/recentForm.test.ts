import { describe, expect, it } from 'vitest';
import { recentForm, recentForms, rivalForm, suggestDifficulty, type FormKick, type RivalKick } from './recentForm';

const shot = (success: boolean, changes: Partial<FormKick> = {}): FormKick => ({
  mode: 'shooter', role: 'shooter', difficulty: 'pro', outcome: success ? 'goal' : 'saved', success, ...changes,
});
const series = (n: number, successes: number, changes: Partial<FormKick> = {}) => Array.from({ length: n }, (_, i) => shot(i < successes, changes));
describe('recent form', () => {
  it('compares equal non-overlapping windows in chronological order and ignores older kicks', () => {
    const records = [...series(8, 8), ...series(10, 3), ...series(10, 8)];
    expect(recentForm(records, 'shooter', 'pro')).toEqual({ previous: { attempts: 10, success: 3 }, latest: { attempts: 10, success: 8 }, sample: 20 });
  });
  it('excludes other difficulties, roles, online games and non-counted training', () => {
    const records = [...series(10, 3), ...series(10, 8, { mode: 'shootout' }), ...series(20, 20, { mode: 'practice' }), ...series(20, 20, { mode: 'tutorial' }), ...series(20, 20, { mode: 'duel' }), ...series(20, 20, { difficulty: 'amateur' }), ...series(20, 20, { role: 'keeper' })];
    expect(recentForm(records, 'shooter', 'pro')).toEqual({ previous: { attempts: 10, success: 3 }, latest: { attempts: 10, success: 8 }, sample: 20 });
  });
  it('does not count misses or posts as keeper save opportunities', () => {
    const keep = (success: boolean) => shot(success, { mode: 'keeper', role: 'keeper', outcome: success ? 'saved' : 'goal' });
    const records = [...Array.from({ length: 10 }, (_, i) => keep(i < 2)), ...Array.from({ length: 10 }, (_, i) => keep(i < 6)), ...series(20, 0, { mode: 'keeper', role: 'keeper', outcome: 'miss' }), ...series(20, 0, { mode: 'keeper', role: 'keeper', outcome: 'post' })];
    expect(recentForm(records, 'keeper', 'pro')).toEqual({ previous: { attempts: 10, success: 2 }, latest: { attempts: 10, success: 6 }, sample: 20 });
  });
  it('shows a partial latest window but never compares unequal or overlapping samples', () => {
    expect(recentForm(series(4, 2), 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 4, success: 2 }, sample: 4 });
    expect(recentForm([...series(9, 9), ...series(10, 0)], 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 10, success: 0 }, sample: 19 });
    expect(recentForm([], 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 0, success: 0 }, sample: 0 });
  });
});

describe('rival form',()=>{
  const rival=(success:boolean,extra:Partial<RivalKick>={}):RivalKick=>({...shot(success),opponentId:'brandt',...extra});
  it('uses at most the latest ten comparable shots against the chosen rival at the exact difficulty',()=>{
    const records=[...Array.from({length:8},()=>rival(true)),...Array.from({length:10},(_,i)=>rival(i<3)),
      rival(true,{opponentId:'mizuno'}),rival(true,{difficulty:'world'}),rival(true,{mode:'duel'}),rival(true,{mode:'practice'})];
    expect(rivalForm(records,'brandt','shooter','pro')).toEqual({attempts:10,success:3});
    expect(rivalForm(records,'mizuno','shooter','pro')).toEqual({attempts:1,success:1});
  });
  it('counts only actual keeper save opportunities, including normal shootouts',()=>{
    const keep=(success:boolean,extra:Partial<RivalKick>={})=>rival(success,{opponentId:'vega',mode:'keeper',role:'keeper',outcome:success?'saved':'goal',...extra});
    expect(rivalForm([keep(true,{mode:'shootout'}),keep(false),keep(false,{outcome:'miss'}),keep(false,{outcome:'post'}),keep(true,{mode:'tutorial'})],'vega','keeper','pro')).toEqual({attempts:2,success:1});
    expect(rivalForm([keep(true)],'brandt','keeper','pro')).toEqual({attempts:0,success:0});
  });
});

describe('difficulty progression from two comparable recent windows',()=>{
  const form=(a:number,b:number)=>({previous:{attempts:10,success:a},latest:{attempts:10,success:b},sample:20});
  it('suggests one step up only after two independently strong windows',()=>{
    expect(suggestDifficulty('shooter','pro',form(8,9))).toEqual({difficulty:'world',direction:'up'});
    expect(suggestDifficulty('keeper','amateur',form(5,6))).toEqual({difficulty:'pro',direction:'up'});
    expect(suggestDifficulty('shooter','pro',form(6,10))).toBeNull();
    expect(suggestDifficulty('keeper','pro',form(4,7))).toBeNull();
    expect(suggestDifficulty('shooter','legend',form(10,10))).toBeNull();
  });
  it('offers a gentler level only for two persistently low windows, never below beginner',()=>{
    expect(suggestDifficulty('shooter','world',form(4,3))).toEqual({difficulty:'pro',direction:'down'});
    expect(suggestDifficulty('keeper','pro',form(1,0))).toEqual({difficulty:'amateur',direction:'down'});
    expect(suggestDifficulty('keeper','pro',form(0,3))).toBeNull();
    expect(suggestDifficulty('shooter','beginner',form(0,0))).toBeNull();
  });
  it('does not recommend from a small sample or incomparable keeper misses',()=>{
    expect(suggestDifficulty('shooter','pro',recentForm(series(19,19),'shooter','pro'))).toBeNull();
    const records=series(20,0,{mode:'keeper',role:'keeper',outcome:'miss'});
    expect(suggestDifficulty('keeper','pro',recentForm(records,'keeper','pro'))).toBeNull();
  });
});

it('builds the same recent windows for all difficulties in one backwards pass',()=>{
  const levels=['beginner','amateur','pro','world','legend'] as const;
  const mixed=Array.from({length:143},(_,i)=>shot(i%3!==0,{difficulty:levels[i%5]!,mode:i%9===0?'duel':'shootout',role:i%4===0?'keeper':'shooter',outcome:i%7===0?'miss':i%3===0?'goal':'saved'}));
  for(const role of ['keeper','shooter'] as const){
    const result=recentForms(mixed,role);
    for(const d of levels)expect(result.byDifficulty[d]).toEqual(recentForm(mixed,role,d));
  }
  let reads=0;
  const records=Array.from({length:100_000},()=>({...shot(true),get difficulty(){reads++;return 'pro' as const;}}));
  const recent=recentForms(records,'shooter');
  expect(recent.latestDifficulty).toBe('pro');expect(recent.byDifficulty.pro.latest.success).toBe(10);expect(reads).toBe(100_000);
});
