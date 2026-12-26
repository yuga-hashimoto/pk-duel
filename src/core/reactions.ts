import { smooth } from './mathx';

/* Reactions during a match: what the CPU does with them, and when a body may act one out.
   A gesture has the number of its stamp (EMOTES in duel/protocol). */

/** Seconds: a gesture, its way in and out, the way out when the body is suddenly needed, and how long one waits for a free body. */
export const GESTURE = { length: 2.2, rise: 0.25, fall: 0.35, cut: 0.2, patience: 4 } as const;
export interface Gesture { i: number; /** when it was asked for */ at: number; /** when the body began, null while it waits */ from: number | null; /** how much of the body it has, 0..1 */ w: number; /** on its way out early */ out?: boolean }

/** One frame later: null once the gesture is over or has waited too long. `free`: nothing can be read from the body now. */
export function stepGesture(g: Gesture, time: number, dt: number, free: boolean): Gesture | null {
  if (g.from === null && time - g.at >= GESTURE.patience) return null; // too late to mean anything
  if (g.from === null && !free) return g;
  const from = g.from ?? time, age = time - from;
  if (age >= GESTURE.length) return null;
  if (g.out || !free) { const w = g.w - dt / GESTURE.cut; return w > 0 ? { ...g, from, w, out: true } : null; }
  return { ...g, from, w: smooth(0, GESTURE.rise, age) * (1 - smooth(GESTURE.length - GESTURE.fall, GESTURE.length, age)) };
}

const pick = (list: readonly number[], r: number, chance: number): number | null => (r < chance ? list[Math.floor((r / chance) * list.length)]! : null);
const ANSWERS: readonly (readonly number[])[] = [[0], [5, 2], [1], [1, 0], [1, 4], [1, 3]];
/** What the CPU sends back to a stamp; null = it lets it pass. */
export const cpuAnswer = (i: number, random: () => number): number | null => pick(ANSWERS[i] ?? [], random(), 0.7);
/** What the CPU makes of a kick, now and then. `glad`: the kick went its way. */
export const cpuMood = (glad: boolean, random: () => number): number | null => pick(glad ? [1, 2] : [3, 4, 5], random(), 0.45);
