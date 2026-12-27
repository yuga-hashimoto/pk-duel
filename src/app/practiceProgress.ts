/** Session-only training counters, never persisted or used for rewards. */
export interface PracticeProgress {
  attempts: number;
  successes: number;
  streak: number;
  best: number;
}
export const emptyPractice = (): PracticeProgress => ({ attempts: 0, successes: 0, streak: 0, best: 0 });
export function practiceAttempt(p: PracticeProgress, success: boolean): PracticeProgress {
  const streak = success ? p.streak + 1 : 0;
  return { attempts: p.attempts + 1, successes: p.successes + Number(success), streak, best: Math.max(p.best, streak) };
}
