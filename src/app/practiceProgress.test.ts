import { expect, it } from 'vitest';
import { emptyPractice, practiceAttempt, nextPracticeSpeed, paceAttempt, practicePaceStreak, practiceKeeperOutcomes } from './practiceProgress';

it('counts only completed attempts and retains the best streak after a miss', () => {
  const p = [true, true, false, true, false, true, true, true].reduce(practiceAttempt, emptyPractice());
  expect(p).toEqual({ attempts: 8, successes: 6, streak: 3, best: 3 });
  expect(practiceAttempt(p, false)).toEqual({ attempts: 9, successes: 6, streak: 0, best: 3 });
});
it('does not mutate previous HUD snapshots or carry counts to a new session', () => {
  const fresh = emptyPractice();
  expect(practiceAttempt(fresh, false)).toEqual({ attempts: 1, successes: 0, streak: 0, best: 0 });
  expect(fresh).toEqual(emptyPractice());
  expect(emptyPractice()).not.toBe(fresh);
});

it('offers the next pace only after three successes at this pace and never exceeds real time',()=>{
  expect(nextPracticeSpeed(.5,2)).toBeNull();
  expect(nextPracticeSpeed(.5,3)).toBe(.75);
  expect(nextPracticeSpeed(.75,3)).toBe(1);
  expect(nextPracticeSpeed(.75,0)).toBeNull();
  expect(nextPracticeSpeed(1,99)).toBeNull();
  expect(nextPracticeSpeed(NaN,3)).toBeNull();
});

it('keeps completed objective attempts at their actual speed without mutating previous snapshots',()=>{
  let perPace=paceAttempt([],0.5,true);
  const frozen=perPace;
  perPace=paceAttempt(perPace,0.5,false);
  perPace=paceAttempt(perPace,0.75,true);
  perPace=paceAttempt(perPace,1,false);
  expect(frozen).toEqual([{scale:.5,attempts:1,successes:1}]);
  expect(perPace).toEqual([{scale:.5,attempts:2,successes:1},{scale:.75,attempts:1,successes:1},{scale:1,attempts:1,successes:0}]);
});

it('counts only measured reactions at the played pace and does not mutate previous rows',()=>{
  let rows=paceAttempt([],0.5,true,300);
  const prior=rows;
  rows=paceAttempt(rows,0.5,false,null);
  rows=paceAttempt(rows,0.5,true,200);
  rows=paceAttempt(rows,0.75,false,450);
  rows=paceAttempt(rows,0.75,true,NaN);
  expect(rows).toEqual([
    {scale:.5,attempts:3,successes:2,reactionSamples:2,reactionTotalMs:500,bestReactionMs:200},
    {scale:.75,attempts:2,successes:1,reactionSamples:1,reactionTotalMs:450,bestReactionMs:450},
  ]);
  expect(prior).toEqual([{scale:.5,attempts:1,successes:1,reactionSamples:1,reactionTotalMs:300,bestReactionMs:300}]);
});

it('offers slower practice only after three consecutive actionable misses at the same pace',()=>{
  expect(nextPracticeSpeed(1,-2)).toBeNull();expect(nextPracticeSpeed(1,-3)).toBe(.75);
  expect(nextPracticeSpeed(.75,-3)).toBe(.5);expect(nextPracticeSpeed(.5,-9)).toBeNull();
  expect(['failure','failure','failure'].reduce((s,x)=>practicePaceStreak(s,x as 'failure'),0)).toBe(-3);
  expect(practicePaceStreak(-2,'neutral')).toBe(0);
  expect(practicePaceStreak(-2,'success')).toBe(1);
  expect(practicePaceStreak(2,'failure')).toBe(-1);
  expect(practicePaceStreak(2,'success')).toBe(3);
});


it('retains the complete physical goalkeeper outcomes at every pace without changing drill objective counts',()=>{
  let rows=paceAttempt([], .75, true, 200, 'goal');
  const original=rows;
  for(let i=0;i<23;i++)rows=paceAttempt(rows,.75,false,null,'miss');
  rows=paceAttempt(rows,1,false,230,'saved');
  rows=paceAttempt(rows,1,true,null,'post');
  expect(practiceKeeperOutcomes(rows)).toEqual({goals:1,saves:1,offTarget:24});
  expect(practiceKeeperOutcomes(original)).toEqual({goals:1,saves:0,offTarget:0});
  expect(rows.map(r=>r.successes)).toEqual([1,1]);
  expect(practiceKeeperOutcomes([])).toBeNull();
  expect(practiceKeeperOutcomes(paceAttempt(rows,1,true))).toBeNull();
});
