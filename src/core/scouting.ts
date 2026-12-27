export interface Tendency<K extends string> { key: K; fraction: number }
/** Ordered base weights, rather than a prediction of an individual kick. */
export function tendencies<K extends string>(keys: readonly K[], weights: Readonly<Partial<Record<K, number>>>): Tendency<K>[] {
  const entries = keys.map(key => ({ key, weight: weights[key] ?? 0 })).filter(x => Number.isFinite(x.weight) && x.weight > 0);
  const total = entries.reduce((n, x) => n + x.weight, 0);
  return entries.sort((a, b) => b.weight - a.weight).map(x => ({ key: x.key, fraction: x.weight / total }));
}
