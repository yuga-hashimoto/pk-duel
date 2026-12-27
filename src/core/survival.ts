/** A bounded, unranked arcade run. One non-goal ends the streak. */
export const SURVIVAL_LIMIT = 100;
export function survivalScore(results: readonly boolean[]): number {
  const miss = results.indexOf(false);
  return Math.min(SURVIVAL_LIMIT, miss < 0 ? results.length : miss);
}
export function survivalFinished(results: readonly boolean[]): boolean {
  return results.includes(false) || results.length >= SURVIVAL_LIMIT;
}
export function sanitizeSurvivalBest(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= SURVIVAL_LIMIT ? value : 0;
}
export function survivalBestAfter(previous: number, results: readonly boolean[]): number {
  const best = sanitizeSurvivalBest(previous);
  return survivalFinished(results) ? Math.max(best, survivalScore(results)) : best;
}
