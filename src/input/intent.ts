import { IDEAL_RELEASE } from '../core/constants';
import type { Input, KickSim } from '../core/session';
import type { Shot } from '../core/types';
import type { Asked } from './hub';

type Kick = Pick<KickSim, 'phase' | 't' | 'locked'>;
interface Hands { /** a finger is on the screen */ touching: boolean; /** and is moving */ drawing: boolean }

/** Until here a flick is a plan that another flick replaces; from here on it is final. Time slows at the same moment. */
export const FINAL_FROM = -0.72;
/** A plan that nobody replaced is carried out now, as early as a taker who has made up their mind. */
export const DECIDE = -0.4;
/** Nobody can dive earlier than this and still be in the air when the ball comes. */
export const DIVE_FROM = -0.75;
/** A tap means "hold the middle" only when the ball is about to be struck. */
export const STAY_FROM = -0.35;

/** Turns what the hands did into what the body does, depending on the moment. A movement at the wrong time never costs the kick. */
export class Intent {
  /** the taker has chosen, and may still change it */
  plan: Shot | null = null;
  /** the last swipe came before anybody could dive; wall-clock ms */
  tooEarly = -Infinity;

  reset(): void { this.plan = null; this.tooEarly = -Infinity; }

  /** The first flick starts the run-up and is the kick, unless a later one replaces it. */
  shoot(i: Asked, s: Kick, h: Hands): Input {
    if (s.locked || s.phase === 'flight' || s.phase === 'result') return i;
    if (i.shot && (s.phase === 'ready' || s.t < FINAL_FROM)) { this.plan = i.shot; i.shot = null; }
    const { plan } = this; if (i.shot || !plan || s.phase !== 'runup') return i;
    // Whoever keeps a finger on the screen is still thinking.
    if (!h.drawing && s.t >= (h.touching ? IDEAL_RELEASE : DECIDE)) i.shot = plan;
    else { const later = i.pending; i.pending = () => later?.() ?? plan; }
    return i;
  }

  /** A swipe long before the kick becomes a fake step to that side, and the dive is still there. */
  keep(i: Asked, s: Kick, now: number): Input {
    const running = s.phase === 'runup' || s.phase === 'flight';
    if (i.dive && !(running && s.t >= DIVE_FROM)) { this.tooEarly = now; if (s.phase === 'runup') i.feint ||= Math.sign(i.dive.x) as -1 | 0 | 1; i.dive = null; }
    if (i.stay && !i.dive && running && s.t >= STAY_FROM) i.dive = { x: 0, y: 1 };
    return i;
  }
}
