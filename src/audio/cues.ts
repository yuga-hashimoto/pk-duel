import type { Outcome, Role } from '../core/types';
import type { Name } from './audio';

export interface Cue { name: Name; gain: number; pitch: number; pan: number; delay: number }

/** A keeper is glad of every kick that stayed out, a taker of one that went in. Watching (no role) is for the goals. */
export const gladFor = (role: Role | null, outcome: Outcome): boolean => (role === 'keeper' ? outcome !== 'goal' : outcome === 'goal');

/** What is heard after a kick. `r`: a source of random numbers from 0 up to 1. */
export function cuesFor(outcome: Outcome, glad: boolean, r: () => number): Cue[] {
  const vary = 0.97 + r() * 0.06, far = r() < 0.5 ? -0.8 : 0.8;
  const cue = (name: Name, gain: number, delay = 0, pan = 0, pitch = vary): Cue => ({ name, gain, pitch, pan, delay });
  // The referee confirms a goal while the net is still moving.
  const goal = outcome === 'goal' ? [cue('whistle', 0.7, 0.25, 0.2, 1)] : [];
  if (glad) return [cue('cheer', 1), cue('claps', 0.55, 1.4), ...goal];
  const near = outcome === 'miss' || outcome === 'post';
  return [...goal, near ? cue('ooh', 1) : cue('groan', 0.9), cue('cheer', 0.45, 0.1, far, 1.05)];
}
