import { clamp, smooth } from '../mathx';
import { Rng } from '../rng';
import { idleInput, type Input, type KickSim } from '../session';
import type { ShooterCues, Vec2 } from '../types';
import { CueBuffer, readKeeper } from './perception';

/** Models of human players, for balancing and tests. They see only the opponent's visible cues, with human delay. */
export type BotKind = 'observer' | 'random' | 'early';
const HUMAN_DELAY = 0.23;
/** Seeing which way the keeper goes, choosing the other side and moving the thumb, in the player's own time. */
const SEE = 0.3, FLICK = 0.12;

export class Bot {
  private readonly rng: Rng;
  private readonly seeShooter = new CueBuffer<ShooterCues>(HUMAN_DELAY);
  private goal: Vec2; private side: { at: number; dir: number } | null = null; private readonly release: number; private readonly diveAt: number; private dived = false;
  constructor(private readonly kind: BotKind, seed: number, ballSpeed = 20) {
    this.rng = new Rng(seed);
    const r = this.rng;
    this.goal = { x: (r.chance(0.5) ? 1 : -1) * r.range(2.4, 2.95), y: r.chance(0.55) ? r.range(0.3, 0.6) : r.range(1.55, 1.95) };
    // Those who watch wait as long as they dare; the others flick when it suits them.
    this.release = kind === 'observer' ? -0.085 + r.gauss() * 0.015 : kind === 'early' ? r.range(-0.8, -0.6) : r.range(-0.4, -0.15);
    // A good player times the dive by the pace of the opponent; nobody can wait for the ball itself.
    this.diveAt = kind === 'early' ? -0.6 : clamp(10.9 / ballSpeed - 0.56, -0.2, 0.15) + r.gauss() * 0.03;
  }

  input(sim: KickSim): Input {
    return sim.o.human === 'shooter' ? this.shoot(sim) : this.keep(sim);
  }

  private shoot(sim: KickSim): Input {
    const inp = idleInput(), { t } = sim;
    if (sim.phase === 'ready') return { ...inp, start: true };
    const dir = readKeeper(sim.keeper.cues), pace = sim.o.cfg.focus;
    if (this.kind === 'observer' && dir !== 0 && !this.side) this.side = { at: t, dir };
    const seen = this.side !== null && t >= this.side.at + (SEE + FLICK) * pace;
    if (seen) this.goal = { x: -this.side!.dir * 2.5, y: 0.6 };
    if (sim.locked || (!seen && t < this.release)) return inp;
    // A thumb is not a ruler: about five degrees of direction and an eighth of the length.
    const r = this.rng, aim = { x: this.goal.x + r.gauss() * 0.45, y: Math.max(0.15, this.goal.y + r.gauss() * (0.12 + 0.1 * this.goal.y)) };
    return { ...inp, shot: { technique: 'inside', aim, power: clamp(0.6 + r.gauss() * 0.15, 0.2, 1), curl: 0 } };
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
