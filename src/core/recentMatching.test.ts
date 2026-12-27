import {expect,it,vi} from 'vitest';
import {recentMatching} from './recentMatching';

it('finds the newest matching observations in chronological order without traversing old history',()=>{
  const values=Array.from({length:100_000},(_,i)=>i);
  const matches=vi.fn((v:number)=>v%2===0);
  expect(recentMatching(values,20,matches)).toEqual(Array.from({length:20},(_,i)=>99_960+i*2));
  expect(matches).toHaveBeenCalledTimes(40);
});
it('returns every available match when the sample is sparse and never searches for a zero sample',()=>{
  const matches=vi.fn((v:number)=>v%4===0);
  expect(recentMatching([0,1,2,3,4,5,6,7],20,matches)).toEqual([0,4]);
  expect(matches).toHaveBeenCalledTimes(8);
  matches.mockClear();expect(recentMatching([1,2,3],0,matches)).toEqual([]);
  expect(matches).not.toHaveBeenCalled();
});
