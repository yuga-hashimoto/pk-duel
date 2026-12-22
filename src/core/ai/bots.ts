import { IDEAL_RELEASE } from '../constants';
import { clamp, smooth } from '../mathx';
import { Rng } from '../rng';
import { idleInput, type Input, type KickSim } from '../session';
import type { KeeperCues, ShooterCues, Vec2 } from '../types';
import { CueBuffer, readKeeper } from './perception';

/** Models of human players, for balancing and tests. They see only the opponent's visible cues, with human delay. */
export type BotKind = 'observer' | 'random' | 'early';
const HUMAN_DELAY = 0.23;

export class Bot {
  private readonly rng: Rng;
  private readonly seeShooter = new CueBuffer<ShooterCues>(HUMAN_DELAY);
  private readonly seeKeeper = new CueBuffer<KeeperCues>(HUMAN_DELAY);
  private aim: Vec2; private goal: Vec2; private released = false; private readonly release: number; private readonly diveAt: number; private dived = false;
  constructor(private readonly kind: BotKind, seed: number, ballSpeed = 20) {
    this.rng = new Rng(seed);
    const r = this.rng;
    this.goal = { x: (r.chance(0.5) ? 1 : -1) * r.range(2.4, 2.95), y: r.chance(0.55) ? r.range(0.3, 0.6) : r.range(1.55, 1.95) };
    this.aim = { x: 0, y: 0.9 };
    this.release = IDEAL_RELEASE + r.gauss() * 0.022;
    // A good player times the dive by the pace of the opponent; nobody can wait for the ball itself.
    this.diveAt = kind === 'early' ? -0.6 : clamp(10.9 / ballSpeed - 0.56, -0.2, 0.15) + r.gauss() * 0.03;
  }

  input(sim: KickSim): Input {
    return sim.o.human === 'shooter' ? this.shoot(sim) : this.keep(sim);
  }

  private shoot(sim: KickSim): Input {
    const inp = idleInput(), { t } = sim;
    this.seeKeeper.push(t, sim.keeper.cues);
    if (sim.phase === 'ready') return { ...inp, start: true };
    if (this.kind === 'observer' && t < this.release) {
      const seen = this.seeKeeper.at(t), side = seen ? readKeeper(seen.cues) : 0;
      if (side !== 0 && Math.sign(this.goal.x) === side) this.goal = { x: -side * 2.5, y: 0.5 };
    }
    // An observer hides the aim near the middle and moves late; the others go straight to their corner.
    const from = this.kind === 'observer' ? -0.42 : -1.2, speed = this.kind === 'observer' ? 14 : 6;
    if (t > from) {
      const d = Math.hypot(this.goal.x - this.aim.x, this.goal.y - this.aim.y), s = Math.min(1, (speed / 120) / Math.max(d, 1e-6));
      this.aim = { x: this.aim.x + (this.goal.x - this.aim.x) * s, y: this.aim.y + (this.goal.y - this.aim.y) * s };
    }
    const rel = t >= this.release && !this.released;
    if (rel) this.released = true;
    return { ...inp, aim: this.aim, holding: t > this.release - 0.55 && !this.released, released: rel };
  }

  private keep(sim: KickSim): Input {
    const inp = idleInput(), { t } = sim;
    this.seeShooter.push(t, sim.shooter.cues);
    if (this.dived || t < this.diveAt || sim.phase === 'ready') return inp;
    this.dived = true;
    if (this.kind === 'random') return { ...inp, dive: this.goal };
    const seen = this.seeShooter.at(t)!, c = seen.cues, n = this.rng.gauss() * 0.03;
    if (this.kind === 'early') return { ...inp, dive: { x: Math.sign(c.gazeYaw + n * 0.3) * 2.6, y: 0.7 } };
    // Experience: a half-turned hip at this moment means a fully turned one at contact.
    const lead = sim.o.cfg.tellLead, ramp = Math.max(0.35, smooth(-lead - 0.12, -lead * 0.45, seen.t));
    const w = seen.t < -0.22 ? 0 : 0.5;
    const yaw = (c.hipYaw / (1.6 * sim.o.cfg.tell) / ramp) * (1 - w) + (c.plantFootYaw / (1.7 * sim.o.cfg.tell)) * w + n;
    const x = clamp(Math.tan(yaw) * 11 * 1.25, -3, 3);
    return { ...inp, dive: { x: Math.abs(x) < 0.8 ? 0 : Math.sign(x) * Math.max(2.1, Math.abs(x)), y: c.trunkLean < 0 ? 1.65 : 0.5 } };
  }
}
