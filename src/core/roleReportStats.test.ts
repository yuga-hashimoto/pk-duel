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
    const keep=r.filter(k=>k.role==='keeper');
    const keeperOutcomes=role==='keeper'?{saves:keep.filter(k=>k.outcome==='saved').length,goals:keep.filter(k=>k.outcome==='goal').length,offTarget:keep.filter(k=>k.outcome==='miss'||k.outcome==='post').length}:null;
    expect(report).toEqual({keeperOutcomes,summary:summarize(r,{role}),zones:zoneStats(r,role),strengths:strengths(r,role),techniques:techniqueStats(r,role),streak:bestStreak(r,role),recent:r.filter(k=>k.role===role).slice(-20),byDifficulty:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,summarize(r,{role,difficulty:d})])),reactionSamples:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,r.filter(k=>k.role===role&&k.difficulty===d&&Number.isFinite(k.reactionMs)&&k.reactionMs!>0).length]))});
  }
});
it('visits the full history once and retains only the latest twenty records in order',()=>{
  let reads=0;
  const records=Array.from({length:100_000},(_,i)=>({...base,at:i,get mode(){reads++;return 'shootout' as const;}}));
  const report=roleReportStats(records,'keeper');
  expect(report.summary.kicks).toBe(100_000);expect(report.reactionSamples.pro).toBe(100_000);expect(reads).toBe(100_000);
  expect(report.recent.map(k=>k.at)).toEqual(Array.from({length:20},(_,i)=>99980+i));
});

it('isolates all diagnosis and streaks to one difficulty while retaining the overall comparison',()=>{
  const records:KickRecord[]=[
    {...base,at:1,difficulty:'pro',success:true,outcome:'saved',reactionMs:50},
    {...base,at:2,difficulty:'legend',success:false,outcome:'goal',reactionMs:150},
    {...base,at:3,difficulty:'pro',success:true,outcome:'saved',reactionMs:100,technique:'instep'},
    {...base,at:4,difficulty:'pro',mode:'practice',success:false,outcome:'goal',reactionMs:500},
    {...base,at:5,difficulty:'pro',success:false,outcome:'miss',reactionMs:null},
  ];
  const full=roleReportStats(records,'keeper');
  const filtered=roleReportStats(records,'keeper','pro');
  const expected=roleReportStats(records.filter(k=>k.difficulty==='pro'),'keeper');
  expect(filtered).toEqual({...expected,byDifficulty:full.byDifficulty,reactionSamples:full.reactionSamples});
  expect(filtered.summary).toMatchObject({kicks:3,success:2,reactionMs:75});
  expect(filtered.streak).toBe(2);
  expect(filtered.recent.map(k=>k.at)).toEqual([1,3,5]);
  expect(roleReportStats(records,'keeper','beginner').summary.kicks).toBe(0);
});

it('distinguishes saves, conceded goals and off-target shots at the selected report level',()=>{
  const rows:KickRecord[]=[
    {...base,outcome:'saved',success:true},{...base,outcome:'goal',success:false},
    {...base,outcome:'miss',success:true},{...base,outcome:'post',success:false},
    {...base,outcome:'goal',difficulty:'legend',success:false},
    {...base,outcome:'saved',mode:'practice',success:true},
    {...base,outcome:'saved',role:'shooter',success:false},
  ];
  expect(roleReportStats(rows,'keeper','pro').keeperOutcomes).toEqual({saves:1,goals:1,offTarget:2});
  expect(roleReportStats(rows,'keeper').keeperOutcomes).toEqual({saves:1,goals:2,offTarget:2});
  expect(roleReportStats(rows,'shooter').keeperOutcomes).toBeNull();
});
