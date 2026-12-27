import type { Difficulty, KickRecord, Role } from './types';
import { DIFFICULTY_ORDER } from './difficulty';
import {recentMatching} from './recentMatching';

export type FormKick = Pick<KickRecord, 'mode' | 'role' | 'difficulty' | 'outcome' | 'success'>;
export interface FormWindow { attempts: number; success: number }
export interface RecentForm { latest: FormWindow; previous: FormWindow | null; sample: number }

const comparableRole=(k:FormKick,role:Role)=>k.role===role
  &&(k.mode===role||k.mode==='shootout')&&(role==='shooter'||k.outcome==='goal'||k.outcome==='saved');
export const comparableFormKick=(k:FormKick,role:Role,difficulty:Difficulty)=>k.difficulty===difficulty&&comparableRole(k,role);

/** Only comparable, counted CPU attempts. Goalkeepers cannot save an off-target shot. */
export function recentForm(records: readonly FormKick[], role: Role, difficulty: Difficulty): RecentForm {
  const recent = recentMatching(records,20,k=>comparableFormKick(k,role,difficulty));
  return formFromWindow(recent);
}
function formFromWindow(recent:readonly FormKick[]):RecentForm{
  const window = (kicks: readonly FormKick[]): FormWindow => ({
    attempts: kicks.length, success: kicks.filter(k => k.success).length,
  });
  return { latest: window(recent.slice(-10)), previous: recent.length === 20 ? window(recent.slice(0, 10)) : null, sample: recent.length };
}

/** Build all five recent form windows by inspecting each record at most once. */
export function recentForms(records:readonly FormKick[],role:Role){
  const windows=Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,[]])) as unknown as Record<Difficulty,FormKick[]>;
  let latestDifficulty:Difficulty|null=null,filled=0;
  for(let i=records.length-1;i>=0&&filled<DIFFICULTY_ORDER.length;i--){
    const k=records[i]!,difficulty=k.difficulty;
    if(!Object.hasOwn(windows,difficulty)||!comparableRole(k,role))continue;
    latestDifficulty??=difficulty;
    const row=windows[difficulty];if(row.length===20)continue;
    row.push(k);if(row.length===20)filled++;
  }
  return {latestDifficulty,byDifficulty:Object.fromEntries(DIFFICULTY_ORDER.map(d=>[d,formFromWindow(windows[d].reverse())])) as Record<Difficulty,RecentForm>};
}

export type RivalKick = FormKick & Pick<KickRecord,'opponentId'>;
/** Same counted CPU scope as recent form, narrowed to the selected rival. */
export function rivalForm(records:readonly RivalKick[],opponentId:string,role:Role,difficulty:Difficulty):FormWindow {
  const recent=recentMatching(records,10,k=>k.opponentId===opponentId&&comparableFormKick(k,role,difficulty));
  return {attempts:recent.length,success:recent.filter(k=>k.success).length};
}


export interface DifficultySuggestion {difficulty:Difficulty;direction:'up'|'down'}

/** A deliberately conservative coaching heuristic, not a statistical guarantee
 * or automatic difficulty change. Require both disjoint 10-kick windows to
 * cross role-specific thresholds; goalkeeper samples already exclude misses. */
export function suggestDifficulty(role:Role,difficulty:Difficulty,form:RecentForm):DifficultySuggestion|null{
  const i=DIFFICULTY_ORDER.indexOf(difficulty),prior=form.previous,latest=form.latest;
  if(i<0||form.sample!==20||!prior||prior.attempts!==10||latest.attempts!==10)return null;
  if([prior.success,latest.success].some(n=>!Number.isInteger(n)||n<0||n>10))return null;
  const high=role==='shooter'?8:5,low=role==='shooter'?4:1;
  if(prior.success>=high&&latest.success>=high&&i<DIFFICULTY_ORDER.length-1)return {difficulty:DIFFICULTY_ORDER[i+1]!,direction:'up'};
  if(prior.success<=low&&latest.success<=low&&i>0)return {difficulty:DIFFICULTY_ORDER[i-1]!,direction:'down'};
  return null;
}
