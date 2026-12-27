import {expect,it} from 'vitest';
import {DIFFICULTY_ORDER} from './difficulty';
import {bestStreak,counted,roleReportStats,strengths,summarize,techniqueStats,zoneStats} from './stats';
import type {KickRecord} from './types';
const base:KickRecord={at:0,mode:'shootout',role:'keeper',difficulty:'pro',opponentId:'aoi',success:true,outcome:'saved',target:{x:1,y:1},crossing:{x:1,y:1},speed:20,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:45,timingErrorMs:0,decisions:[],technique:'curl'};

it('matches every existing lifetime, per-level, diagnostic and recent calculation on mixed history',()=>{
  const records=Array.from({length:171},(_,i)=>({...base,
    at:i,role:i%3===0?'shooter' as const:'keeper' as const,mode:i%11===0?'practice' as const:i%13===0?'tutorial' as const:i%7===0?'duel' as const:'shootout' as const,
    difficulty:DIFFICULTY_ORDER[i%5]!,success:i%4!==0,outcome:i%5===0?'miss' as const:i%4===0?'goal' as const:'saved' as const,
    reactionMs:i%7===0?null:i%9===0?NaN:i+10,timingErrorMs:i%8===0?null:i%10===0?Infinity:i,
    target:{x:i%3===0?NaN:i%5-2,y:i%2?2:.4},crossing:i%9===0?null:{x:i%5-2,y:i%3},technique:i%6===0?undefined:'curl' as const,
  }));
  for(const role of ['keeper','shooter'] as const){
    const r=counted(records);
    const report=roleReportStats(records,role);
    expect(report).toEqual({summary:summarize(r,{role}),zones:zoneStats(r,role),strengths:strengths(r,role),techniques:techniqueStats(r,role),streak:bestStreak(r,role),recent:r.filter(k=>k.role===role).slice(-20),byDifficulty:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,summarize(r,{role,difficulty:d})])),reactionSamples:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,r.filter(k=>k.role===role&&k.difficulty===d&&Number.isFinite(k.reactionMs)&&k.reactionMs!>0).length]))});
  }
});
it('visits the full history once and retains only the latest twenty records in order',()=>{
  let reads=0;
  const records=Array.from({length:100_000},(_,i)=>({...base,at:i,get mode(){reads++;return 'shootout' as const;}}));
  const report=roleReportStats(records,'keeper');
  expect(report.summary.kicks).toBe(100_000);expect(report.reactionSamples.pro).toBe(100_000);expect(reads).toBe(100_000);
  expect(report.recent.map(k=>k.at)).toEqual(Array.from({length:20},(_,i)=>99980+i));
});
