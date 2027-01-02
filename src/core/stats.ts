import {DIFFICULTY_ORDER} from './difficulty';
import { IDEAL_RELEASE } from './constants';
import {recentMatching} from './recentMatching';
import { TECHNIQUE_ORDER } from './kick';
import { clamp } from './mathx';
import type { TargetZone } from './targetDrill';
import type { Difficulty, KickRecord, Role, Technique, Vec2, Zone } from './types';

/** Goal split: 3 columns x 2 rows, index = row*3 + col+1 (0 = low left as the shooter sees it). */
export const ZONES: readonly Zone[] = ([0, 1] as const).flatMap((row) => ([-1, 0, 1] as const).map((col) => ({ col, row })));
export const ZONE_SIDE = 1.22, ZONE_HEIGHT = 1.15;
export const zoneIndex = (p: Vec2) => (p.y > ZONE_HEIGHT ? 3 : 0) + (p.x < -ZONE_SIDE ? 0 : p.x > ZONE_SIDE ? 2 : 1);

export interface ZoneStat { attempts: number; success: number }
export interface Summary { kicks: number; success: number; rate: number | null; reactionMs: number | null; bestReactionMs: number | null; /** how long before the strike you decided */ leadMs: number | null }

/** Practice and tutorial kicks never count. */
export const counted = (r: readonly KickRecord[]) => r.filter((k) => k.mode !== 'practice' && k.mode !== 'tutorial');

interface SummaryAccumulator {kicks:number;success:number;reactionCount:number;reactionTotal:number;reactionBest:number;leadCount:number;leadTotal:number}
const newSummary=():SummaryAccumulator=>({kicks:0,success:0,reactionCount:0,reactionTotal:0,reactionBest:Infinity,leadCount:0,leadTotal:0});
function addSummary(a:SummaryAccumulator,k:KickRecord):void{
  a.kicks++;if(k.success)a.success++;
  const reaction=k.reactionMs;
  if(reaction!==null&&Number.isFinite(reaction)&&reaction>0){a.reactionCount++;a.reactionTotal+=reaction;a.reactionBest=Math.min(a.reactionBest,reaction);}
  const timing=k.timingErrorMs;
  if(timing!==null&&Number.isFinite(timing)){a.leadCount++;a.leadTotal+=Math.max(0,-IDEAL_RELEASE*1000-timing);}
}
function finishSummary(a:SummaryAccumulator):Summary{
  return {kicks:a.kicks,success:a.success,rate:a.kicks?a.success/a.kicks:null,reactionMs:a.reactionCount?a.reactionTotal/a.reactionCount:null,
    bestReactionMs:a.reactionCount?a.reactionBest:null,leadMs:a.leadCount?a.leadTotal/a.leadCount:null};
}

/** Stream counters in chronological order without allocating a reaction array. */
export function summarize(records:readonly KickRecord[],by:{role?:Role;difficulty?:Difficulty}={}):Summary{
  const a=newSummary();
  for(const k of records){if((by.role&&k.role!==by.role)||(by.difficulty&&k.difficulty!==by.difficulty))continue;addSummary(a,k);}
  return finishSummary(a);
}

/** Diagnostic breakdowns have a narrower denominator than the match score itself. */
const analyzable = (k:KickRecord,role:Role):boolean => k.role===role && (role==='keeper'
  ? k.outcome==='goal'||k.outcome==='saved'
  : Number.isFinite(k.timingErrorMs)&&Number.isFinite(k.target.x)&&Number.isFinite(k.target.y));

/** Shooter: where you actually aimed. Keeper: on-target shots, using actual crossing when available. */
export function zoneStats(records: readonly KickRecord[], role: Role): ZoneStat[] {
  const z = ZONES.map(() => ({ attempts: 0, success: 0 }));
  for (const k of records) {
    if (!analyzable(k,role)) continue;
    const point=role==='shooter'?k.target:(k.crossing??k.target);
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y))continue;
    const s = z[zoneIndex(point)]!;
    s.attempts++; if (k.success) s.success++;
  }
  return z;
}

/** Success by kind of kick: yours as a shooter, the opponents' as a keeper. Older records without a kind are left out. */
export function techniqueStats(records: readonly KickRecord[], role: Role): Partial<Record<Technique, ZoneStat>> {
  const out: Partial<Record<Technique, ZoneStat>> = {};
  for (const k of records) {
    if (!analyzable(k,role)||!k.technique||!TECHNIQUE_ORDER.includes(k.technique)) continue;
    const s = out[k.technique] ?? { attempts: 0, success: 0 };
    out[k.technique] = { attempts: s.attempts + 1, success: s.success + (k.success ? 1 : 0) };
  }
  return out;
}

/**
 * Recommend an isolated keeper drill from recent on-target CPU shots at one difficulty.
 * A miss or post is not a failed save. Require five attempts and at least three goals
 * conceded before calling a technique a weakness; ignore old/online/training records.
 */
export function keeperFocus(records: readonly KickRecord[], difficulty: Difficulty): (ZoneStat & { technique: Technique }) | null {
  const recent = recentMatching(records,60,(k) => k.role === 'keeper' && k.difficulty === difficulty
    && (k.mode === 'keeper' || k.mode === 'shootout')
    && (k.outcome === 'goal' || k.outcome === 'saved'))
    .filter((k) => k.technique && TECHNIQUE_ORDER.includes(k.technique));
  const by = techniqueStats(recent, 'keeper');
  const list = TECHNIQUE_ORDER.flatMap((technique) => by[technique] ? [{ technique, ...by[technique] }] : [])
    .filter((s) => s.attempts >= 5 && s.attempts - s.success >= 3 && s.success / s.attempts < 0.6)
    .sort((a, b) => a.success / a.attempts - b.success / b.attempts || b.attempts - a.attempts);
  return list[0] ?? null;
}

/**
 * Coach a repeatedly unsuccessful intended shot area using recent, released CPU kicks
 * at the selected difficulty. No-input defaults are not meaningful aiming attempts.
 */
export function shooterFocus(records: readonly KickRecord[], difficulty: Difficulty): (ZoneStat & { zone: TargetZone }) | null {
  const recent = recentMatching(records,60,(k) => k.role === 'shooter' && k.difficulty === difficulty
    && (k.mode === 'shooter' || k.mode === 'shootout')
    && k.timingErrorMs !== null && Number.isFinite(k.timingErrorMs)
    && Number.isFinite(k.target.x) && Number.isFinite(k.target.y));
  const ranked = zoneStats(recent, 'shooter').map((s, zone) => ({ ...s, zone: zone as TargetZone }))
    .filter((s) => s.attempts >= 5 && s.attempts - s.success >= 3 && s.success / s.attempts < 0.6)
    .sort((a, b) => a.success / a.attempts - b.success / b.attempts || b.attempts - a.attempts || a.zone - b.zone);
  return ranked[0] ?? null;
}

export function strengths(records: readonly KickRecord[], role: Role, min = 3): { best: number | null; worst: number | null } {
  return strengthsFromZones(zoneStats(records,role),min);
}
function strengthsFromZones(zones:readonly ZoneStat[],min=3):{best:number|null;worst:number|null}{
  const z = zones.map((s, i) => ({ i, n: s.attempts, r: s.attempts ? s.success / s.attempts : 0 })).filter((s) => s.n >= min);
  if (z.length < 2) return { best: null, worst: null };
  const sorted = [...z].sort((a, b) => b.r - a.r || b.n - a.n), best = sorted[0]!, worst = sorted[sorted.length - 1]!;
  return best.r === worst.r ? { best: null, worst: null } : { best: best.i, worst: worst.i };
}

export function bestStreak(records: readonly KickRecord[], role: Role): number {
  let cur = 0, best = 0;
  for (const k of records) if (k.role === role) { cur = k.success ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
}

/** One chronological pass for the entire role report, including all five
 * difficulty counters, diagnostic denominators and a bounded recent ring. */
export function roleReportStats(records:readonly KickRecord[],role:Role,difficulty?:Difficulty){
  const total=newSummary(),levels=Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,newSummary()])) as Record<Difficulty,SummaryAccumulator>;
  const zones=ZONES.map(()=>({attempts:0,success:0})),techniques:Partial<Record<Technique,ZoneStat>>={};
  const recent:KickRecord[]=[];let next=0,run=0,streak=0;
  const keeperOutcomes=role==='keeper'?{saves:0,goals:0,offTarget:0}:null;
  for(const k of records){
    const mode=k.mode;if(k.role!==role||mode==='practice'||mode==='tutorial')continue;
    if(Object.hasOwn(levels,k.difficulty))addSummary(levels[k.difficulty],k);
    // The overall comparison remains available while drilling into one level.
    if(difficulty&&k.difficulty!==difficulty)continue;
    addSummary(total,k);
    if(keeperOutcomes){if(k.outcome==='saved')keeperOutcomes.saves++;else if(k.outcome==='goal')keeperOutcomes.goals++;else if(k.outcome==='post'||k.outcome==='miss')keeperOutcomes.offTarget++;}
    run=k.success?run+1:0;streak=Math.max(streak,run);
    if(recent.length<20)recent.push(k);else{recent[next]=k;next=(next+1)%20;}
    if(!analyzable(k,role))continue;
    const point=role==='shooter'?k.target:(k.crossing??k.target);
    if(Number.isFinite(point.x)&&Number.isFinite(point.y)){const z=zones[zoneIndex(point)]!;z.attempts++;if(k.success)z.success++;}
    if(k.technique&&TECHNIQUE_ORDER.includes(k.technique)){
      const t=techniques[k.technique]??(techniques[k.technique]={attempts:0,success:0});t.attempts++;if(k.success)t.success++;
    }
  }
  return {keeperOutcomes,summary:finishSummary(total),zones,strengths:strengthsFromZones(zones),techniques,streak,
    recent:next?[...recent.slice(next),...recent.slice(0,next)]:recent,
    byDifficulty:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,finishSummary(levels[d])])) as Record<Difficulty,Summary>,
    reactionSamples:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,levels[d].reactionCount])) as Record<Difficulty,number>};
}

/** Recency-weighted habits the CPU may use. Everything here comes from finished kicks. */
export interface Habits {
  /** probability per zone of your shots */
  shots: number[];
  /** your dives: left / centre / right (world x) */
  dives: [number, number, number];
  /** share of your dives that started before the shooter had locked */
  early: number;
  /** how much of your shooting has been slow balls; stays low until you have shown a couple */
  soft: number;
  weight: number;
}
/** Unaccepted inputs are not decisions. They still occupy a time slot so past tendencies decay. */
export const habits = (records: readonly KickRecord[], halfLife = 8, role?:Role): Habits => learnt(records.slice(-41).map(k => {
  // Evidence about the other role is not evidence about the current one.
  // Leave its recency slot in place so old observations still fade.
  if(role&&k.role!==role)return null;
  if (k.role === 'shooter') {
    if (!Number.isFinite(k.timingErrorMs) || !Number.isFinite(k.target.x) || !Number.isFinite(k.target.y)) return null;
  } else if (!k.keeperTarget || !Number.isFinite(k.keeperTarget.x) || !Number.isFinite(k.keeperTarget.y)
    || !Number.isFinite(k.keeperCommitAt) || !Number.isFinite(k.shooterLockedAt)) return null;
  return trait(k);
}), halfLife);
/** The CPU only uses a short window of counted kicks at its own difficulty. */
export const habitsForDifficulty = (records:readonly KickRecord[],difficulty:Difficulty,role?:Role):Habits =>
  habits(recentMatching(records,41,k=>k.mode!=='practice'&&k.mode!=='tutorial'&&k.difficulty===difficulty),8,role);
/** m/s at contact under which a ball was stroked rather than struck (a chip is slow by nature). */
const SOFT_BALL = 15;
/** What one kick tells about you, as a small number that fits into a message: 0-5 the zone of your shot (12-17 the same for a slow ball), 6-8 your dive to the left, centre or right, 9-11 the same when you went before the shooter had decided. */
export function trait(k: Pick<KickRecord, 'role' | 'target' | 'keeperTarget' | 'keeperCommitAt' | 'shooterLockedAt' | 'speed' | 'technique'>): number {
  if (k.role === 'shooter') return zoneIndex(k.target) + (k.technique !== 'panenka' && k.speed < SOFT_BALL ? 12 : 0);
  const x = k.keeperTarget?.x ?? 0; return (k.keeperCommitAt !== null && k.keeperCommitAt < k.shooterLockedAt ? 9 : 6) + (x < -0.7 ? 0 : x > 0.7 ? 2 : 1);
}
/** From traits, oldest first. */
export function learnt(traits: readonly (number|null)[], halfLife = 8): Habits {
  const shots = ZONES.map(() => 0.35), dives: [number, number, number] = [0.6, 0.6, 0.6];
  let early = 0, n = 0, soft = 0, aimed = 0, weight = 0, i = 0;
  for (const k of [...traits].reverse()) {
    const w = 0.5 ** (i++ / halfLife);
    if (i > 40) break;
    if (k === null) continue;
    weight += w;
    if (k < 6 || k >= 12) { shots[k % 6]! += w; aimed += w; if (k >= 12) soft += w; } else { dives[k % 3]! += w; n += w; if (k > 8) early += w; }
  }
  const norm = (v: number[]) => { const s = v.reduce((a, b) => a + b, 0); return v.map((x) => x / s); };
  return { shots: norm(shots), dives: norm(dives) as [number, number, number], early: n ? early / n : 0, soft: aimed ? soft / aimed * clamp(soft / 2, 0, 1) : 0, weight: clamp(weight / 5, 0, 1) };
}
