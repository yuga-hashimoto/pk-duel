import { expect,it } from 'vitest';
import { counted,habits,habitsForDifficulty,learnt,trait } from './stats';
import type { KickRecord } from './types';

const kick=(p:Partial<KickRecord>={}):KickRecord=>({
  at:0,mode:'shootout',role:'shooter',difficulty:'pro',opponentId:'mizuno',success:false,outcome:'miss',
  target:{x:0,y:.5},crossing:null,speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,
  reactionMs:null,timingErrorMs:null,decisions:[],...p,
});
it('does not infer a shot habit from automatic no-input kicks or a dive habit from standing still',()=>{
  const absent=Array.from({length:10},()=>kick()).concat(Array.from({length:10},()=>kick({role:'keeper'})));
  expect(habits(absent)).toEqual(habits([]));
});
it('still learns deliberately released missed shots and accepted dives including 0ms',()=>{
  const shooter=kick({target:{x:2.5,y:2},timingErrorMs:0});
  const keeper=kick({role:'keeper',keeperTarget:{x:-2.5,y:1},keeperCommitAt:0});
  expect(habits([shooter,keeper])).toEqual(learnt([trait(shooter),trait(keeper)]));
});
it('ages old decisions without teaching the CPU phantom direction when recent inputs are absent',()=>{
  const known=kick({target:{x:2.5,y:2},timingErrorMs:0});
  const h=habits([known]), aged=habits([known,...Array.from({length:8},()=>kick())]);
  expect(aged.weight).toBeCloseTo(h.weight/2);
  expect(aged.shots[5]!).toBeGreaterThan(aged.shots[1]!);
  expect(aged.shots[5]!).toBeLessThan(h.shots[5]!);
  expect(habits([known,...Array.from({length:40},()=>kick())])).toEqual(habits([]));
});
it('does not learn corrupted nonfinite target, input time or commit time',()=>{
  expect(habits([kick({target:{x:NaN,y:.5},timingErrorMs:0}),kick({timingErrorMs:NaN}),
    kick({role:'keeper',keeperTarget:{x:2,y:1},keeperCommitAt:NaN}),
    kick({role:'keeper',keeperTarget:{x:NaN,y:1},keeperCommitAt:0})])).toEqual(habits([]));
});

it('keeps identical difficulty-specific habits including missed inputs and duel slots',()=>{
  const records=Array.from({length:180},(_,i)=>kick({
    difficulty:i%3===0?'world':'pro',
    mode:i%7===0?'practice':i%11===0?'tutorial':i%5===0?'duel':'shootout',
    target:{x:i%2?2.5:-2.5,y:1.5},timingErrorMs:i%4===0?null:0,
  }));
  expect(habitsForDifficulty(records,'pro')).toEqual(habits(counted(records).filter(k=>k.difficulty==='pro')));
  expect(habitsForDifficulty(records,'world')).toEqual(habits(counted(records).filter(k=>k.difficulty==='world')));
  expect(habitsForDifficulty(records,'legend')).toEqual(habits([]));
});
it('does not inspect old history with sufficient recent matching kicks',()=>{
  let reads=0;
  const records=Array.from({length:100000},()=>({ ...kick({timingErrorMs:0}),get difficulty(){reads++;return 'pro' as const} }));
  expect(habitsForDifficulty(records,'pro')).toEqual(habits(records.slice(-41)));
  expect(reads).toBe(41);
});

it('does not treat playing the other role as evidence about this role’s choices',()=>{
  const shot=kick({target:{x:2.5,y:2},timingErrorMs:0});
  const dive=kick({role:'keeper',keeperTarget:{x:-2.5,y:1},keeperCommitAt:0});
  const keepOnly=Array.from({length:10},()=>dive),shootOnly=Array.from({length:10},()=>shot);
  expect(habitsForDifficulty(keepOnly,'pro','shooter')).toEqual(habits([]));
  expect(habitsForDifficulty(shootOnly,'pro','keeper')).toEqual(habits([]));
  // Other-role attempts still consume elapsed history; they do not create a phantom habit.
  expect(habitsForDifficulty([shot,...keepOnly.slice(0,8)],'pro','shooter')).toEqual(learnt([trait(shot),...Array(8).fill(null)]));
  expect(habitsForDifficulty([dive,...shootOnly.slice(0,8)],'pro','keeper')).toEqual(learnt([trait(dive),...Array(8).fill(null)]));
});
