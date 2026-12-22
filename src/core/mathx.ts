export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number) => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp01((v - a) / (b - a));
/** 0 before a, 1 after b, smooth in between (a < b). */
export const smooth = (a: number, b: number, v: number) => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};
export const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 2;
/** Frame-rate independent exponential approach. */
export const damp = (cur: number, target: number, rate: number, dt: number) => lerp(target, cur, Math.exp(-rate * dt));
/** Move towards target by at most maxStep. */
export const approach = (cur: number, target: number, maxStep: number) => cur + clamp(target - cur, -maxStep, maxStep);
/** 0→1→0 bump on [a,b]. */
export const bump = (a: number, b: number, v: number) => Math.sin(Math.PI * invLerp(a, b, v)) ** 2;

export type Key = readonly [t: number, v: number];

/** Monotone-ish cubic through keys (finite-difference tangents, clamped so it never overshoots). */
export function track(keys: readonly Key[], t: number): number {
  const n = keys.length;
  const first = keys[0]!, last = keys[n - 1]!;
  if (t <= first[0]) return first[1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (keys[i + 1]![0] < t) i++;
  const [t0, v0] = keys[i]!, [t1, v1] = keys[i + 1]!;
  const h = t1 - t0, d = (v1 - v0) / h;
  const slope = (j: number) => {
    if (j <= 0 || j >= n - 1) return 0;
    const a = (keys[j]![1] - keys[j - 1]![1]) / (keys[j]![0] - keys[j - 1]![0]);
    const b = (keys[j + 1]![1] - keys[j]![1]) / (keys[j + 1]![0] - keys[j]![0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const lim = 3 * Math.abs(d);
  const m0 = clamp(slope(i), -lim, lim), m1 = clamp(slope(i + 1), -lim, lim);
  const s = (t - t0) / h, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * m1;
}
