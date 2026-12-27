import { DAILY_KICKS, dailyBestAfter, dailyRole, sanitizeDailyBest, type DailyBest } from './daily';
import type { Role } from './types';

export const WEEK_DAYS = 7;
export type DailyHistory = readonly DailyBest[];
export const EMPTY_DAILY_HISTORY: DailyHistory = [];
export interface DailyWeekDay { day: number; role: Role; best: number | null }

/** The latest best is authoritative. Keep only valid, deduplicated days in its seven-day window. */
export function sanitizeDailyHistory(raw: unknown, latest: DailyBest): DailyHistory {
  const valid = sanitizeDailyBest(latest);
  if (valid.day < 0) return EMPTY_DAILY_HISTORY;
  const byDay = new Map<number, number>([[valid.day, valid.best]]);
  if (Array.isArray(raw)) for (const item of raw) {
    const row = sanitizeDailyBest(item);
    if (row.day < Math.max(0, valid.day - WEEK_DAYS + 1) || row.day >= valid.day) continue;
    byDay.set(row.day, Math.max(byDay.get(row.day) ?? 0, row.best));
  }
  return [...byDay].sort(([a], [b]) => a - b).map(([day, best]) => ({ day, best }));
}

/** Completed five-kick runs only; repeats and a backwards clock cannot overwrite the record. */
export function dailyHistoryAfter(previous: DailyHistory, latest: DailyBest, day: number, results: readonly boolean[]): DailyHistory {
  if (results.length !== DAILY_KICKS || !Number.isSafeInteger(day) || day < 0 || day > 1e6 || day < latest.day) return previous;
  const best = dailyBestAfter(latest, day, results);
  return sanitizeDailyHistory([...previous, latest], best);
}

/** A rolling seven calendar days. Zero is a completed challenge, null is not played. */
export function dailyWeek(history: DailyHistory, today: number): readonly DailyWeekDay[] {
  const byDay = new Map(history.map(row => [row.day, row.best]));
  return Array.from({ length: WEEK_DAYS }, (_, i) => {
    const day = today - WEEK_DAYS + 1 + i;
    return { day, role: dailyRole(day), best: byDay.get(day) ?? null };
  });
}
