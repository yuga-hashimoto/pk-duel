import type { Difficulty, KickRecord, Role } from './types';

export type FormKick = Pick<KickRecord, 'mode' | 'role' | 'difficulty' | 'outcome' | 'success'>;
export interface FormWindow { attempts: number; success: number }
export interface RecentForm { latest: FormWindow; previous: FormWindow | null; sample: number }

/** Only comparable, counted CPU attempts. Goalkeepers cannot save an off-target shot. */
export function recentForm(records: readonly FormKick[], role: Role, difficulty: Difficulty): RecentForm {
  const recent = records.filter(k => k.role === role && k.difficulty === difficulty &&
    (k.mode === role || k.mode === 'shootout') &&
    (role === 'shooter' || k.outcome === 'goal' || k.outcome === 'saved')).slice(-20);
  const window = (kicks: readonly FormKick[]): FormWindow => ({
    attempts: kicks.length, success: kicks.filter(k => k.success).length,
  });
  return { latest: window(recent.slice(-10)), previous: recent.length === 20 ? window(recent.slice(0, 10)) : null, sample: recent.length };
}

export type RivalKick = FormKick & Pick<KickRecord,'opponentId'>;
/** Same counted CPU scope as recent form, narrowed to the selected rival. */
export function rivalForm(records:readonly RivalKick[],opponentId:string,role:Role,difficulty:Difficulty):FormWindow {
  return recentForm(records.filter(k=>k.opponentId===opponentId),role,difficulty).latest;
}
